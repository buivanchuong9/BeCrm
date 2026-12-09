import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ChatCall, Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  AppError,
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
} from '../../core/errors/app-error';
import { ERROR_CATALOG } from '../../core/errors/error-codes';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { PortalId } from '../../core/security/portals';
import { ChatAccessService } from '../chat/chat-access.service';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  MAX_MEETING_MS,
  MAX_PARTICIPANTS,
  REVOCATION_SWEEP_MS,
  TELEMEDICINE_CONSENT,
} from '../meetings/meeting-rules';
import { VIDEO_PROVIDER, VideoProvider } from '../meetings/video-provider';
import { StaffChatService } from '../staff-chat/staff-chat.service';

/** How long a call rings. An unanswered patient call ends after it. */
export const RING_MS = 60_000;
/** A seat whose owner never shows up on the media server is freed after this. */
const ABSENT_MS = 60_000;
const NOT_FOUND = 'Không tìm thấy cuộc gọi.';

export type CallRole = 'host' | 'patient' | 'clinician';

const WITH_CONTEXT = {
  participants: true,
  group: { select: { name: true, directKey: true, deletedAt: true } },
  conversation: {
    select: {
      status: true,
      assignedStaffId: true,
      patientId: true,
      patient: { select: { userId: true, name: true } },
    },
  },
} satisfies Prisma.ChatCallInclude;

type Call = Prisma.ChatCallGetPayload<{ include: typeof WITH_CONTEXT }>;

// One each, so the generated error documentation lists exactly these.
const ended = () => new ConflictAppError('MEETING_ENDED', ERROR_CATALOG.MEETING_ENDED.message);
const full = () => new ConflictAppError('MEETING_FULL', ERROR_CATALOG.MEETING_FULL.message);
const consentNeeded = () =>
  new ConflictAppError('MEETING_CONSENT_REQUIRED', ERROR_CATALOG.MEETING_CONSENT_REQUIRED.message);
const VISIT_CALL_RUNNING =
  'Người bệnh đang trong cuộc gọi khám trực tuyến. Hãy vào cuộc gọi đó thay vì gọi riêng.';

const switchedOff = () =>
  new ConflictAppError('MEETING_NOT_CONFIGURED', ERROR_CATALOG.MEETING_NOT_CONFIGURED.message);

/**
 * Calls inside the chat. Who may be in one is exactly who may read that chat now:
 * for a patient conversation the patient and the staff member in charge of it, for a
 * staff group its members. Appointment calls are a separate thing (see meetings).
 */
@Injectable()
export class CallsService {
  private readonly logger = new Logger(CallsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: ChatAccessService,
    private readonly groups: StaffChatService,
    @Inject(VIDEO_PROVIDER) private readonly provider: VideoProvider,
  ) {}

  /**
   * The appointment call this patient is in right now, if any. The two kinds of call have
   * different purposes: an appointment call is the clinical visit (consent version, care
   * relationships, up to five seats, bound to one appointment); a chat call is an ad-hoc
   * ring from a conversation. They must not compete for the same patient, so while the
   * visit call runs, the chat cannot ring the patient into a second room.
   */
  private runningVisitCall(patientId: string) {
    return this.prisma.meeting.findFirst({
      where: { status: 'in_progress', appointment: { patientId } },
      select: { id: true, appointmentId: true },
    });
  }

  /** Whether the camera button of a patient conversation is shown, and why not usable. */
  async conversationState(principal: AuthenticatedPrincipal, conversationId: string) {
    const conversation = await this.access.loadVisible(principal, conversationId);
    const running = await this.running({ conversationId });
    let reason: string | null = null;
    if (principal.portal === 'admin') {
      if (conversation.status === 'closed') reason = 'Hội thoại đã đóng.';
      else if (conversation.assignedStaffId !== principal.userId) {
        reason = 'Chỉ người đang phụ trách hội thoại mới gọi được.';
      }
    }
    const visit = running ? null : await this.runningVisitCall(conversation.patientId);
    if (visit && !reason) reason = VISIT_CALL_RUNNING;
    return {
      enabled: this.provider.enabled,
      canStart: this.provider.enabled && principal.portal === 'admin' && !reason,
      reason,
      callId: running?.id ?? null,
      // Where to go instead: the appointment call that is already open for this patient.
      visitAppointmentId: visit?.appointmentId ?? null,
    };
  }

  async groupState(principal: AuthenticatedPrincipal, groupId: string) {
    await this.groups.requireMember(principal, groupId);
    const running = await this.running({ groupId });
    return {
      enabled: this.provider.enabled,
      canStart: this.provider.enabled,
      reason: null,
      callId: running?.id ?? null,
    };
  }

  /** The staff member in charge calls the patient. */
  async startForConversation(principal: AuthenticatedPrincipal, conversationId: string) {
    this.access.assertPortal(principal, 'admin');
    const conversation = await this.access.loadVisible(principal, conversationId);
    this.assertEnabled();
    if (conversation.status === 'closed' || conversation.assignedStaffId !== principal.userId) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ người đang phụ trách một hội thoại đang mở mới gọi được.',
      );
    }
    if (await this.runningVisitCall(conversation.patientId)) {
      throw new ConflictAppError('MEETING_NOT_AVAILABLE', VISIT_CALL_RUNNING);
    }
    const patient = await this.prisma.patient.findUniqueOrThrow({
      where: { id: conversation.patientId },
      select: { userId: true },
    });
    if (!patient.userId) {
      throw new ConflictAppError('MEETING_NOT_AVAILABLE', 'Người bệnh chưa có tài khoản để gọi.');
    }
    return this.open(
      principal,
      { conversationId, organizationId: conversation.organizationId },
      [principal.userId, patient.userId],
      { conversationId },
    );
  }

  /** Any member of a group calls the group. */
  async startForGroup(principal: AuthenticatedPrincipal, groupId: string) {
    const group = await this.groups.requireMember(principal, groupId);
    this.assertEnabled();
    return this.open(
      principal,
      { groupId, organizationId: group.organizationId },
      [principal.userId],
      { groupId },
    );
  }

  /** Calls ringing for this person now. Asked often, so cheap when there are none. */
  async incoming(principal: AuthenticatedPrincipal) {
    if (!this.provider.enabled) return { enabled: false, calls: [] };
    const base = {
      endedAt: null,
      startedAt: { gt: new Date(Date.now() - RING_MS) },
      startedBy: { not: principal.userId },
      NOT: { declinedBy: { has: principal.userId } },
    };
    const rows = await this.prisma.chatCall.findMany({
      where:
        principal.portal === 'user'
          ? { ...base, answeredAt: null, conversation: { patient: { userId: principal.userId } } }
          : {
              ...base,
              group: {
                deletedAt: null,
                members: { some: { userId: principal.userId, acceptedAt: { not: null } } },
              },
              participants: { none: { userId: principal.userId, leftAt: null } },
            },
      include: WITH_CONTEXT,
    });
    const calls = [];
    for (const call of rows) {
      if (!(await this.mayAttend(principal, call))) continue;
      const caller = await this.nameOf(call.startedBy);
      calls.push({
        callId: call.id,
        callerName: caller,
        groupName: call.group && !call.group.directKey ? call.group.name : null,
      });
    }
    return { enabled: true, calls };
  }

  async context(principal: AuthenticatedPrincipal, callId: string) {
    const call = await this.load(principal, callId);
    const role = this.roleOf(principal, call);
    const isPatient = role === 'patient';
    const title = isPatient
      ? await this.nameOf(call.startedBy)
      : (call.conversation?.patient.name ??
        (call.group?.directKey
          ? await this.nameOf(call.participants.find((p) => p.userId !== principal.userId)?.userId)
          : call.group!.name));
    return {
      id: call.id,
      kind: call.conversationId ? 'conversation' : 'group',
      title,
      role,
      ended: !!call.endedAt,
      endReason: call.endReason,
      consentRequired: isPatient && !(await this.consented(call.conversation!.patientId)),
      patientId: isPatient ? call.conversation!.patientId : null,
      participants: await this.roster(call),
      maxParticipants: call.conversationId ? 2 : MAX_PARTICIPANTS,
    };
  }

  /** The person pressed "answer": the call stops ringing while they get ready. */
  async answer(principal: AuthenticatedPrincipal, callId: string) {
    const call = await this.load(principal, callId);
    if (call.startedBy !== principal.userId) {
      await this.prisma.chatCall.updateMany({
        where: { id: call.id, endedAt: null, answeredAt: null },
        data: { answeredAt: new Date() },
      });
    }
    return { ok: true };
  }

  async issueAccess(principal: AuthenticatedPrincipal, callId: string) {
    const call = await this.load(principal, callId);
    this.assertEnabled();
    if (call.endedAt) throw ended();
    if (call.conversation && this.roleOf(principal, call) === 'patient') {
      if (!(await this.consented(call.conversation.patientId))) {
        throw consentNeeded();
      }
    }

    let arrived = false;
    // The row lock makes "count, then take a seat" one step for people joining at once.
    const seat = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx, call.id);
      const fresh = await tx.chatCall.findUniqueOrThrow({
        where: { id: call.id },
        include: { participants: true },
      });
      if (fresh.endedAt) return 'ended' as const;
      const mine = fresh.participants.find((p) => p.userId === principal.userId);
      const others = fresh.participants.filter((p) => !p.leftAt && p.userId !== principal.userId);
      if (others.length >= MAX_PARTICIPANTS) return 'full' as const;
      const now = new Date();
      if (principal.userId !== fresh.startedBy && !fresh.answeredAt) {
        await tx.chatCall.update({ where: { id: call.id }, data: { answeredAt: now } });
      }
      // Told to the group only when someone actually comes in, not on a token renewal.
      arrived = !mine?.joinedAt || !!mine.leftAt;
      return tx.chatCallParticipant.upsert({
        where: { callId_userId: { callId: call.id, userId: principal.userId } },
        create: { callId: call.id, userId: principal.userId, joinedAt: now },
        update: { joinedAt: mine?.leftAt || !mine?.joinedAt ? now : mine.joinedAt, leftAt: null },
      });
    });
    if (seat === 'ended') throw ended();
    if (seat === 'full') throw full();
    // The person who started it was already announced by "started".
    if (arrived && call.groupId && principal.userId !== call.startedBy) {
      await this.groups.callNote(call.groupId, principal.userId, 'đã tham gia cuộc gọi');
    }

    await this.provider.ensureRoom(call.providerRoomName);
    const token = await this.provider.issueToken(
      call.providerRoomName,
      seat.id,
      ACCESS_TOKEN_TTL_SECONDS,
    );
    // It may have ended while the room and token were being made.
    const latest = await this.prisma.chatCall.findUniqueOrThrow({ where: { id: call.id } });
    if (latest.endedAt) {
      await this.close(latest);
      throw ended();
    }
    await this.record(principal.userId, 'call.join_token', call);
    return {
      url: this.provider.clientUrl,
      token,
      expiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000),
      identity: seat.id,
      participants: await this.roster(await this.load(principal, callId)),
    };
  }

  /** In a patient call hanging up ends it; in a group the others carry on. */
  async leave(principal: AuthenticatedPrincipal, callId: string) {
    const call = await this.load(principal, callId);
    if (call.conversationId) {
      await this.finish(call, 'hung_up', principal.userId);
    } else {
      // Someone invited who never came in leaves without an entry.
      const joined = !!(await this.prisma.chatCallParticipant.findFirst({
        where: { callId: call.id, userId: principal.userId, joinedAt: { not: null }, leftAt: null },
      }));
      const { count } = await this.prisma.chatCallParticipant.updateMany({
        where: { callId: call.id, userId: principal.userId, leftAt: null },
        data: { leftAt: new Date() },
      });
      if (!(await this.prisma.chatCallParticipant.count({ where: { callId, leftAt: null } }))) {
        await this.finish(call, 'empty', principal.userId);
      } else if (count && call.groupId && joined) {
        await this.groups.callNote(call.groupId, principal.userId, 'đã rời cuộc gọi');
      }
    }
    return { ok: true };
  }

  async decline(principal: AuthenticatedPrincipal, callId: string) {
    const call = await this.load(principal, callId);
    if (call.startedBy === principal.userId) return this.leave(principal, callId);
    if (call.conversationId) {
      await this.finish(call, 'declined', principal.userId);
    } else {
      await this.prisma.chatCall.updateMany({
        where: { id: call.id, NOT: { declinedBy: { has: principal.userId } } },
        data: { declinedBy: { push: principal.userId } },
      });
    }
    return { ok: true };
  }

  /** The person who started the call ends it for everyone. */
  async end(principal: AuthenticatedPrincipal, callId: string) {
    const call = await this.load(principal, callId);
    if (call.startedBy !== principal.userId) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ người bắt đầu cuộc gọi mới kết thúc được.',
      );
    }
    await this.finish(call, 'hung_up', principal.userId);
    return { ok: true };
  }

  @Cron(CronExpression.EVERY_10_SECONDS)
  async reconcile(): Promise<void> {
    const running = await this.prisma.chatCall.findMany({
      where: { endedAt: null },
      include: WITH_CONTEXT,
    });
    for (const call of running) {
      try {
        await this.check(call);
      } catch {
        this.logger.warn(`Call ${call.id} could not be reconciled; retrying`);
      }
    }
    // Rooms not yet confirmed closed, and recent ones that an old token may reopen.
    const ended = await this.prisma.chatCall.findMany({
      where: {
        endedAt: { not: null },
        OR: [
          { roomClosedAt: null },
          { endedAt: { gt: new Date(Date.now() - REVOCATION_SWEEP_MS) } },
        ],
      },
    });
    for (const call of ended) await this.close(call);
  }

  private async check(call: Call): Promise<void> {
    const age = Date.now() - call.startedAt.getTime();
    if (!this.provider.enabled) return this.finish(call, 'feature_disabled', null);
    if (age > MAX_MEETING_MS) return this.finish(call, 'max_duration', null);
    if (call.conversation && !call.answeredAt && age > RING_MS) {
      return this.finish(call, 'no_answer', null);
    }
    if (call.conversation) {
      const consent = await this.prisma.consent.findUnique({
        where: {
          patientId_type: { patientId: call.conversation.patientId, type: TELEMEDICINE_CONSENT },
        },
      });
      if (
        consent &&
        !consent.granted &&
        consent.withdrawnAt &&
        consent.withdrawnAt > call.startedAt
      ) {
        return this.finish(call, 'consent_withdrawn', null);
      }
    }
    // A credential cannot be taken back, so someone losing access ends the call for all.
    for (const seat of call.participants.filter((p) => !p.leftAt)) {
      const principal = await this.principalOf(seat.userId, call);
      if (!(await this.mayAttend(principal, call))) {
        return this.finish(call, 'access_revoked', null);
      }
    }
    if (age <= ABSENT_MS) return;
    // Browsers that vanished without saying so give their seats back.
    const present = await this.provider.listIdentities(call.providerRoomName);
    if (present.length === 0) return this.finish(call, 'empty', null);
    const gone = call.participants.filter(
      (p) =>
        !p.leftAt &&
        p.joinedAt &&
        Date.now() - p.joinedAt.getTime() > ABSENT_MS &&
        !present.includes(p.id),
    );
    if (gone.length) {
      await this.prisma.chatCallParticipant.updateMany({
        where: { id: { in: gone.map((p) => p.id) } },
        data: { leftAt: new Date() },
      });
      if (call.groupId) {
        for (const seat of gone) await this.groups.callNote(call.groupId, seat.userId, 'đã rời cuộc gọi');
      }
    }
  }

  private assertEnabled(): void {
    if (!this.provider.enabled) throw switchedOff();
  }

  private running(where: { conversationId?: string; groupId?: string }) {
    return this.prisma.chatCall.findFirst({ where: { ...where, endedAt: null } });
  }

  private async open(
    principal: AuthenticatedPrincipal,
    data: { organizationId: string; conversationId?: string; groupId?: string },
    seats: string[],
    origin: { conversationId?: string; groupId?: string },
  ) {
    const existing = await this.running(origin);
    if (existing) return { callId: existing.id };
    try {
      const call = await this.prisma.chatCall.create({
        data: {
          ...data,
          startedBy: principal.userId,
          providerRoomName: `call-${randomUUID()}`,
          participants: { create: seats.map((userId) => ({ userId })) },
        },
      });
      await this.record(principal.userId, 'call.start', call);
      if (call.groupId) await this.groups.callNote(call.groupId, principal.userId, 'đã bắt đầu cuộc gọi nhóm');
      return { callId: call.id };
    } catch (error) {
      // Someone else started it between the look and the write.
      const winner = await this.running(origin);
      if (winner) return { callId: winner.id };
      throw error;
    }
  }

  /** A call the caller has no part in looks exactly like one that does not exist. */
  private async load(principal: AuthenticatedPrincipal, callId: string): Promise<Call> {
    const call = await this.prisma.chatCall.findUnique({
      where: { id: callId },
      include: WITH_CONTEXT,
    });
    if (!call || !(await this.mayAttend(principal, call))) {
      await this.audit.write({
        actorId: principal.userId,
        action: 'call.access_denied',
        resourceType: 'call',
        resourceId: callId,
        organizationId: call?.organizationId,
        result: 'denied',
        sourceModule: 'calls',
      });
      throw new NotFoundAppError(NOT_FOUND);
    }
    return call;
  }

  private async mayAttend(principal: AuthenticatedPrincipal, call: Call): Promise<boolean> {
    try {
      if (call.groupId) {
        await this.groups.requireMember(principal, call.groupId);
        return true;
      }
      if (principal.portal === 'user')
        return call.conversation!.patient.userId === principal.userId;
      // Staff: only whoever started it, while still in charge of a visible conversation.
      if (call.startedBy !== principal.userId) return false;
      if (call.conversation!.assignedStaffId !== principal.userId) return false;
      await this.access.loadVisible(principal, call.conversationId!);
      return true;
    } catch (error) {
      if (error instanceof AppError) return false;
      throw error;
    }
  }

  /** The person as a session would describe them now, for checks made without a request. */
  private async principalOf(userId: string, call: Call): Promise<AuthenticatedPrincipal> {
    const portal: PortalId =
      call.conversation?.patient.userId === userId ? 'user' : ('admin' as const);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        status: true,
        memberships: {
          where: { status: 'active', OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] },
        },
      },
    });
    return {
      userId,
      email: '',
      displayName: '',
      portal,
      memberships: user?.status === 'active' ? user.memberships : [],
    };
  }

  private roleOf(principal: AuthenticatedPrincipal, call: Call): CallRole {
    if (call.startedBy === principal.userId) return 'host';
    return call.conversationId && principal.portal === 'user' ? 'patient' : 'clinician';
  }

  private async roster(call: Call) {
    const seats = call.participants.filter((p) => !p.leftAt);
    const users = await this.prisma.user.findMany({
      where: { id: { in: seats.map((p) => p.userId) } },
      select: { id: true, displayName: true },
    });
    return seats.map((seat) => ({
      identity: seat.id,
      role: (seat.userId === call.startedBy
        ? 'host'
        : seat.userId === call.conversation?.patient.userId
          ? 'patient'
          : 'clinician') as CallRole,
      displayName: users.find((u) => u.id === seat.userId)?.displayName ?? 'Người tham gia',
    }));
  }

  private async nameOf(userId: string | undefined): Promise<string> {
    const user = userId
      ? await this.prisma.user.findUnique({
          where: { id: userId },
          select: { displayName: true },
        })
      : null;
    return user?.displayName ?? 'Người tham gia';
  }

  private async consented(patientId: string): Promise<boolean> {
    const consent = await this.prisma.consent.findUnique({
      where: { patientId_type: { patientId, type: TELEMEDICINE_CONSENT } },
    });
    return !!consent?.granted;
  }

  private async lock(tx: Prisma.TransactionClient, callId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM chat_calls WHERE id = ${callId}::uuid FOR UPDATE`;
  }

  private async finish(call: ChatCall, reason: string, actorId: string | null): Promise<void> {
    const { count } = await this.prisma.chatCall.updateMany({
      where: { id: call.id, endedAt: null },
      data: { endedAt: new Date(), endReason: reason },
    });
    if (count) {
      await this.record(actorId, 'call.end', call, reason);
      await this.noteEnd(call, reason, actorId);
    }
    await this.close(call);
  }

  /** What the group reads when its call is over: who ended it and how long it lasted. */
  private async noteEnd(call: ChatCall, reason: string, actorId: string | null): Promise<void> {
    if (!call.groupId) return;
    const others = await this.prisma.chatCallParticipant.count({
      where: { callId: call.id, userId: { not: call.startedBy }, joinedAt: { not: null } },
    });
    if (!others) {
      await this.groups.callNote(call.groupId, call.startedBy, 'đã gọi nhóm nhưng chưa có ai tham gia');
      return;
    }
    const length = durationText(Date.now() - call.startedAt.getTime());
    if (actorId && reason === 'empty') {
      await this.groups.callNote(call.groupId, actorId, `đã rời cuộc gọi · cuộc gọi kết thúc sau ${length}`);
    } else if (actorId && actorId === call.startedBy) {
      await this.groups.callNote(call.groupId, actorId, `đã kết thúc cuộc gọi nhóm · ${length}`);
    } else {
      await this.groups.callNote(call.groupId, call.startedBy, `đã bắt đầu cuộc gọi nhóm, cuộc gọi đã kết thúc sau ${length}`);
    }
  }

  private async close(call: Pick<ChatCall, 'id' | 'providerRoomName'>): Promise<void> {
    if (!this.provider.configured) return;
    try {
      await this.provider.closeRoom(call.providerRoomName);
      await this.prisma.chatCall.updateMany({
        where: { id: call.id, roomClosedAt: null },
        data: { roomClosedAt: new Date() },
      });
    } catch {
      this.logger.warn(`Room of call ${call.id} is not closed yet; retrying`);
    }
  }

  private async record(
    actorId: string | null,
    action: string,
    call: ChatCall,
    reason?: string,
  ): Promise<void> {
    await this.audit.write({
      actorId,
      action,
      resourceType: 'call',
      resourceId: call.id,
      organizationId: call.organizationId,
      result: 'success',
      reason,
      sourceModule: 'calls',
    });
  }
}

/** "45 giây", "5 phút 12 giây", "1 giờ 3 phút". */
export function durationText(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return minutes ? `${hours} giờ ${minutes} phút` : `${hours} giờ`;
  if (minutes) return seconds ? `${minutes} phút ${seconds} giây` : `${minutes} phút`;
  return `${seconds} giây`;
}
