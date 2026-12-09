import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Meeting, MeetingEndReason, MeetingRole, MeetingStatus, Prisma } from '@prisma/client';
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
import { MeetingAccessService, MeetingAppointment } from './meeting-access.service';
import {
  ABANDONED_APPOINTMENT_STATUSES,
  ACCESS_TOKEN_TTL_SECONDS,
  appointmentBlock,
  GROUP_CONSENT_VERSIONS,
  joinWindow,
  MAX_MEETING_MS,
  MAX_PARTICIPANTS,
  MeetingUnavailableReason,
  REVOCATION_SWEEP_MS,
  TELEMEDICINE_CONSENT,
  UNAVAILABLE_MESSAGES,
} from './meeting-rules';
import { MeetingRequestContext } from './meeting.types';
import { VIDEO_PROVIDER, VideoProvider } from './video-provider';

export const MEETING_NOT_FOUND = 'Không tìm thấy cuộc gọi.';

export const meetingView = (meeting: Meeting) => ({
  id: meeting.id,
  appointmentId: meeting.appointmentId,
  status: meeting.status,
  startedAt: meeting.startedAt,
  expiresAt: meeting.expiresAt,
  endedAt: meeting.endedAt,
  endReason: meeting.endReason,
});

@Injectable()
export class MeetingService {
  private readonly logger = new Logger(MeetingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: MeetingAccessService,
    @Inject(VIDEO_PROVIDER) private readonly provider: VideoProvider,
  ) {}

  /** What the appointment screen needs to decide which button to show. */
  async describe(
    principal: AuthenticatedPrincipal,
    portal: PortalId,
    appointmentId: string,
    context: MeetingRequestContext,
  ) {
    const { appointment, role } = await this.access.authorize(
      principal,
      portal,
      appointmentId,
      context,
    );
    const meeting = await this.prisma.meeting.findFirst({
      where: { appointmentId },
      orderBy: { startedAt: 'desc' },
    });
    const { opensAt, closesAt } = joinWindow(appointment.startAt);
    const consent = await this.consentOf(appointment.patientId);
    const consented = !!consent?.granted && !consent.withdrawnAt;
    const groupConsented = consented && GROUP_CONSENT_VERSIONS.includes(consent.policyVersion);
    const isPatient = role === MeetingRole.patient;
    return {
      appointmentId,
      role,
      unavailableReason: this.block(appointment, new Date()),
      joinOpensAt: opensAt,
      joinClosesAt: closesAt,
      patientId: isPatient ? appointment.patientId : null,
      consentRequired: isPatient && !consented,
      groupConsentMissing: isPatient && consented && !groupConsented,
      guestsAllowed: role === MeetingRole.host && groupConsented,
      maxParticipants: MAX_PARTICIPANTS,
      // Everyone concerned, the patient included, sees who has a place in the call.
      participants: meeting ? await this.roster(meeting.id, appointment) : [],
      meeting: meeting ? meetingView(meeting) : null,
    };
  }

  /** The seats of a call with the names to show. Identities carry no personal data. */
  async roster(meetingId: string, appointment: MeetingAppointment) {
    const seats = await this.prisma.meetingParticipant.findMany({
      where: { meetingId, removedAt: null },
      orderBy: [{ createdAt: 'asc' }, { role: 'asc' }],
    });
    const guests = seats.filter((p) => p.role === MeetingRole.clinician).map((p) => p.userId);
    const users = guests.length
      ? await this.prisma.user.findMany({
          where: { id: { in: guests } },
          select: { id: true, displayName: true },
        })
      : [];
    return seats.map((p) => ({
      identity: p.id,
      role: p.role,
      displayName:
        p.role === MeetingRole.host
          ? appointment.doctor.displayName
          : p.role === MeetingRole.patient
            ? appointment.patient.name
            : (users.find((u) => u.id === p.userId)?.displayName ?? 'Nhân viên y tế'),
      joined: p.state === 'joined',
    }));
  }

  /** The doctor opens the call. Calling it again returns the call that is already open. */
  async start(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    context: MeetingRequestContext,
  ) {
    const { appointment, role } = await this.access.authorize(
      principal,
      'admin',
      appointmentId,
      context,
    );
    this.assertHost(role);
    this.assertEnabled();
    const now = new Date();
    const block = this.block(appointment, now);
    if (block) throw new ConflictAppError('MEETING_NOT_AVAILABLE', UNAVAILABLE_MESSAGES[block]);

    const running = await this.running(appointmentId);
    if (running && running.expiresAt > now) return meetingView(running);
    if (running) {
      await this.finish(running, 'completed', 'max_duration', null, context, {
        patientId: appointment.patientId,
      });
    }

    const roomName = `mtg-${randomUUID()}`;
    await this.provider.ensureRoom(roomName);
    try {
      const meeting = await this.prisma.$transaction(async (tx) => {
        const created = await tx.meeting.create({
          data: {
            organizationId: appointment.organizationId,
            clinicLocationId: appointment.clinicLocationId,
            appointmentId,
            hostUserId: principal.userId,
            providerRoomName: roomName,
            startedAt: now,
            expiresAt: new Date(now.getTime() + MAX_MEETING_MS),
            participants: {
              create: [
                { userId: principal.userId, role: MeetingRole.host },
                // Not null: block() refuses a patient without an account.
                { userId: appointment.patient.userId!, role: MeetingRole.patient },
              ],
            },
          },
        });
        await this.record('meeting.start', created, appointment.patientId, principal, context, tx);
        // The in-app bell, like other appointment events. No push, SMS or e-mail.
        await tx.notification.create({
          data: {
            event: 'meeting.started',
            recipientId: appointment.patient.userId!,
            recipientRole: 'patient',
            channel: 'in_app',
            message: 'Bác sĩ đã bắt đầu cuộc gọi video. Mở lịch hẹn của bạn để vào.',
            relatedPatientId: appointment.patientId,
          },
        });
        return created;
      });
      return meetingView(meeting);
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
        throw error;
      }
      // Another request opened the call first; drop the room made here.
      await this.provider.closeRoom(roomName).catch(() => undefined);
      const winner = await this.running(appointmentId);
      if (!winner) throw error;
      return meetingView(winner);
    }
  }

  /** A short-lived credential for the caller's own seat in this call. */
  async issueAccess(
    principal: AuthenticatedPrincipal,
    portal: PortalId,
    meetingId: string,
    context: MeetingRequestContext,
  ) {
    const loaded = await this.load(principal, portal, meetingId, context);
    const { appointment, role } = loaded;
    let meeting = loaded.meeting;
    this.assertEnabled();
    const refuse = async (error: AppError): Promise<never> => {
      await this.record(
        'meeting.join_refused',
        meeting,
        appointment.patientId,
        principal,
        context,
        undefined,
        { result: 'denied', reason: error.code },
      );
      throw error;
    };

    // A second pass only if the room was replaced while the first credential was made.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const blocked = await this.joinBlock(meeting, appointment, role);
      if (blocked) return refuse(blocked);

      const participants = await this.roster(meetingId, appointment);
      // Recorded before the credential exists, so that removing this seat knows one is out.
      const { count } = await this.prisma.meetingParticipant.updateMany({
        where: { meetingId, userId: principal.userId, removedAt: null },
        data: { tokenIssuedAt: new Date() },
      });
      const own = await this.prisma.meetingParticipant.findUnique({
        where: { meetingId_userId: { meetingId, userId: principal.userId } },
      });
      // The appointment was moved to another account or doctor after the call opened.
      if (!count || !own) throw new NotFoundAppError(MEETING_NOT_FOUND);

      // LiveKit drops empty rooms; recreating keeps the size limit on a rejoin.
      await this.provider.ensureRoom(meeting.providerRoomName);
      const issuedAt = Date.now();
      // Gated: the credential alone opens nothing. `admit` (or the join webhook) grants
      // media after checking the seat, and `revoke` takes it back.
      const token = await this.provider.issueToken(
        meeting.providerRoomName,
        own.id,
        ACCESS_TOKEN_TTL_SECONDS,
        { gated: true },
      );

      // The call may have ended, or the right to join it, while the provider was busy.
      // Ending and removing both commit before they close a room, so either that is
      // visible here or the closing still lies ahead of the room opened above.
      const latest = await this.prisma.meeting.findUniqueOrThrow({ where: { id: meetingId } });
      if (latest.status !== 'in_progress') await this.closeRoom(latest);
      const current = await this.access.find(latest.appointmentId);
      const stillRole =
        current && (await this.access.roleIn(principal.userId, portal, current, meetingId));
      if (!current || !stillRole) throw new NotFoundAppError(MEETING_NOT_FOUND);
      if (latest.providerRoomName !== meeting.providerRoomName) {
        await this.provider.closeRoom(meeting.providerRoomName).catch(() => undefined);
        meeting = latest;
        continue;
      }
      const revoked = await this.joinBlock(latest, current, stillRole);
      if (revoked) return refuse(revoked);

      await this.record('meeting.join_token', meeting, appointment.patientId, principal, context);
      return {
        url: this.provider.clientUrl,
        token,
        expiresAt: new Date(issuedAt + ACCESS_TOKEN_TTL_SECONDS * 1000),
        identity: own.id,
        participants,
      };
    }
    return refuse(
      new ConflictAppError('MEETING_NOT_AVAILABLE', 'Phòng gọi vừa được đổi. Vui lòng thử lại.'),
    );
  }

  /**
   * Gives the caller's own connection the right to publish and subscribe, after checking
   * everything again: the seat, the role, the consent and that the call is still open.
   * Asked by the browser right after it connects or reconnects.
   */
  async admit(
    principal: AuthenticatedPrincipal,
    portal: PortalId,
    meetingId: string,
    context: MeetingRequestContext,
  ) {
    const { meeting, appointment, role } = await this.load(principal, portal, meetingId, context);
    this.assertEnabled();
    const blocked = await this.joinBlock(meeting, appointment, role);
    if (blocked) throw blocked;
    const seat = await this.prisma.meetingParticipant.findFirst({
      where: { meetingId, userId: principal.userId, removedAt: null },
    });
    if (!seat) throw new NotFoundAppError(MEETING_NOT_FOUND);
    if (!(await this.provider.listIdentities(meeting.providerRoomName)).includes(seat.id)) {
      throw new ConflictAppError(
        'MEETING_NOT_AVAILABLE',
        'Chưa kết nối tới phòng gọi. Vui lòng thử lại.',
      );
    }
    if (!(await this.admitSeat(meeting.providerRoomName, meetingId, seat.id))) {
      throw new NotFoundAppError(MEETING_NOT_FOUND);
    }
    return { admitted: true };
  }

  /**
   * Grants media to a connected seat, then looks at the database once more: a removal that
   * committed while the provider was being called must not leave this connection with
   * rights. Returns whether the seat holds them.
   */
  async admitSeat(roomName: string, meetingId: string, seatId: string): Promise<boolean> {
    if (!(await this.seatIsActive(meetingId, seatId))) return false;
    await this.provider.setMediaAccess(roomName, seatId, true);
    if (await this.seatIsActive(meetingId, seatId)) return true;
    await this.provider.setMediaAccess(roomName, seatId, false).catch(() => undefined);
    await this.kick(roomName, seatId);
    return false;
  }

  private async seatIsActive(meetingId: string, seatId: string): Promise<boolean> {
    const seat = await this.prisma.meetingParticipant.findFirst({
      where: { id: seatId, meetingId, removedAt: null, meeting: { status: 'in_progress' } },
      select: { id: true },
    });
    return !!seat;
  }

  /** The caller hung up. The call stays open until the doctor ends it. */
  async leave(
    principal: AuthenticatedPrincipal,
    portal: PortalId,
    meetingId: string,
    context: MeetingRequestContext,
  ) {
    const { meeting, appointment } = await this.load(principal, portal, meetingId, context);
    await this.prisma.meetingParticipant.updateMany({
      where: { meetingId, userId: principal.userId },
      data: { state: 'left', lastLeftAt: new Date() },
    });
    await this.record('meeting.leave', meeting, appointment.patientId, principal, context);
    return meetingView(meeting);
  }

  /** Ends the call for everyone. Only the host, the doctor of the appointment. */
  async end(principal: AuthenticatedPrincipal, meetingId: string, context: MeetingRequestContext) {
    const { meeting, appointment } = await this.loadAsHost(principal, meetingId, context);
    if (meeting.status !== 'in_progress') return meetingView(meeting);
    await this.finish(meeting, 'completed', 'host_ended', principal.userId, context, {
      patientId: appointment.patientId,
    });
    return meetingView(await this.prisma.meeting.findUniqueOrThrow({ where: { id: meetingId } }));
  }

  /**
   * Ends calls that should no longer exist and closes their rooms. It also runs with
   * the feature switched off: that is when every open call has to be shut.
   */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async reconcile(): Promise<void> {
    // Not batched: calls expire after two hours, and none of them may go unchecked.
    const running = await this.prisma.meeting.findMany({
      where: { status: 'in_progress' },
      include: { participants: true },
    });
    const now = new Date();
    for (const meeting of running) {
      try {
        const appointment = await this.access.find(meeting.appointmentId);
        const verdict = await this.verdict(meeting, appointment, now);
        if (verdict) {
          await this.finish(
            meeting,
            verdict.status,
            verdict.reason,
            null,
            {},
            { patientId: appointment?.patientId },
          );
          continue;
        }
        // A guest who no longer looks after the patient, or whom the patient's current
        // consent no longer covers, leaves; the call goes on.
        const removedIds = meeting.participants.filter((s) => s.removedAt).map((s) => s.id);
        const guests = meeting.participants.filter(
          (s) => s.role === MeetingRole.clinician && !s.removedAt,
        );
        if (guests.length) {
          const covered = await this.hasGroupConsent(appointment!.patientId);
          for (const seat of guests) {
            if (covered && (await this.access.isEligibleGuest(seat.userId, appointment!))) continue;
            await this.revoke(meeting, seat.id, null, 'access_revoked', {}, appointment!.patientId);
          }
        }
        await this.sweepRemoved(meeting, removedIds);
      } catch {
        this.logger.warn(`Meeting ${meeting.id} could not be reconciled; retrying`);
      }
    }
    await this.closeRetiredRooms();

    // Rooms not yet confirmed closed, and recently ended ones that an old token may reopen.
    const ended = await this.prisma.meeting.findMany({
      where: {
        status: { not: 'in_progress' },
        OR: [
          { roomClosedAt: null },
          { endedAt: { gt: new Date(now.getTime() - REVOCATION_SWEEP_MS) } },
        ],
      },
    });
    // Not batched either: a cap would leave the same rooms unswept on every pass.
    for (const meeting of ended) await this.closeRoom(meeting);
  }

  /**
   * Takes a guest's seat away without touching anyone else. The room keeps its name.
   *
   * LiveKit cannot withdraw a credential it has already handed out, so the removed person
   * could connect again with the one they hold. That is closed in three layers:
   * 1. the seat is marked removed in the same transaction, so no new credential is issued;
   * 2. this call disconnects the person from the room right away;
   * 3. a join of a removed seat is disconnected again when LiveKit reports it
   *    (MeetingWebhookService), and `reconcile` sweeps whatever is left, which also retries
   *    a disconnect that failed because LiveKit was unreachable.
   * Replaying a held credential therefore buys a few moments inside the room at most, and
   * only until that credential expires.
   */
  async revoke(
    meeting: Meeting,
    seatId: string,
    actorId: string | null,
    reason: string,
    context: MeetingRequestContext,
    patientId: string,
  ): Promise<void> {
    const removedFrom = await this.prisma.$transaction(async (tx): Promise<string | null> => {
      await this.lock(tx, meeting.id);
      const fresh = await tx.meeting.findUniqueOrThrow({ where: { id: meeting.id } });
      if (fresh.status !== 'in_progress') return null;
      const now = new Date();
      const { count } = await tx.meetingParticipant.updateMany({
        where: { id: seatId, meetingId: meeting.id, role: 'clinician', removedAt: null },
        data: { removedAt: now, state: 'left', lastLeftAt: now },
      });
      if (!count) return null;
      await this.audit.write(
        {
          actorId,
          action: 'meeting.participant_removed',
          resourceType: 'meeting',
          resourceId: meeting.id,
          patientId,
          organizationId: meeting.organizationId,
          clinicLocationId: meeting.clinicLocationId,
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          result: 'success',
          reason,
          sourceModule: 'meetings',
          afterRedacted: { appointmentId: meeting.appointmentId, participantId: seatId },
        },
        tx,
      );
      return fresh.providerRoomName;
    });
    if (removedFrom) {
      // Rights first: if the disconnect fails or the person reconnects, they hold none.
      await this.provider.setMediaAccess(removedFrom, seatId, false).catch(() => undefined);
      await this.kick(removedFrom, seatId);
    }
  }

  /** Disconnects one seat. A failure is left to the next sweep: the seat is already removed. */
  async kick(roomName: string, seatId: string): Promise<void> {
    try {
      await this.provider.removeParticipant(roomName, seatId);
    } catch {
      this.logger.warn('A removed participant could not be disconnected yet; retrying');
    }
  }

  /** Disconnects removed seats that are still, or again, in the room. */
  private async sweepRemoved(meeting: Meeting, removedSeatIds: string[]): Promise<void> {
    if (!removedSeatIds.length) return;
    const present = await this.provider.listIdentities(meeting.providerRoomName);
    for (const seatId of removedSeatIds) {
      if (present.includes(seatId)) await this.kick(meeting.providerRoomName, seatId);
    }
  }

  /** Deletes abandoned rooms; one that cannot be deleted stays listed and is retried. */
  async closeRetiredRooms(meetingId?: string): Promise<void> {
    const rows = await this.prisma.meeting.findMany({
      where: { id: meetingId, retiredRoomNames: { isEmpty: false } },
      select: { id: true, retiredRoomNames: true },
    });
    for (const row of rows) {
      for (const name of row.retiredRoomNames) {
        try {
          if (!this.provider.configured) throw new Error('LiveKit credentials are missing');
          await this.provider.closeRoom(name);
          await this.prisma.$executeRaw`
            UPDATE meetings SET retired_room_names = array_remove(retired_room_names, ${name})
            WHERE id = ${row.id}::uuid`;
        } catch {
          this.logger.warn(`A replaced room of meeting ${row.id} is not closed yet; retrying`);
        }
      }
    }
  }

  /** Serialises changes to who is in one call. */
  async lock(tx: Prisma.TransactionClient, meetingId: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM meetings WHERE id = ${meetingId}::uuid FOR UPDATE`;
  }

  async closeRoom(meeting: Pick<Meeting, 'id' | 'providerRoomName'>): Promise<void> {
    if (!this.provider.configured) {
      this.logger.warn(`Room of meeting ${meeting.id} stays open: LiveKit credentials are missing`);
      return;
    }
    try {
      await this.provider.closeRoom(meeting.providerRoomName);
      await this.prisma.meeting.updateMany({
        // Not if the call has since moved to another room.
        where: { id: meeting.id, providerRoomName: meeting.providerRoomName, roomClosedAt: null },
        data: { roomClosedAt: new Date() },
      });
    } catch {
      // roomClosedAt stays null, so the next reconcile tries again.
      this.logger.warn(`Room of meeting ${meeting.id} is not closed yet; retrying`);
    }
  }

  private async verdict(
    meeting: Meeting & { participants: { userId: string; role: MeetingRole }[] },
    appointment: MeetingAppointment | null,
    now: Date,
  ): Promise<{ status: MeetingStatus; reason: MeetingEndReason } | null> {
    if (!this.provider.enabled) return { status: 'completed', reason: 'feature_disabled' };
    if (appointment?.status === 'done') {
      return { status: 'completed', reason: 'appointment_completed' };
    }
    if (
      !appointment ||
      appointment.mode !== 'video' ||
      ABANDONED_APPOINTMENT_STATUSES.includes(appointment.status) ||
      joinWindow(appointment.startAt).opensAt > now
    ) {
      return { status: 'cancelled', reason: 'appointment_changed' };
    }
    if (meeting.expiresAt <= now) return { status: 'completed', reason: 'max_duration' };
    for (const participant of meeting.participants) {
      // A guest losing access does not end the call; reconcile removes that seat.
      if (participant.role === MeetingRole.clinician) continue;
      const portal = participant.role === MeetingRole.host ? 'admin' : 'user';
      if (!(await this.access.takesPart(participant.userId, portal, appointment))) {
        return { status: 'completed', reason: 'access_revoked' };
      }
    }
    // Only a withdrawal made during this call: before it, the patient may not have
    // been asked yet and is still on the way to agreeing.
    const consent = await this.consentOf(appointment.patientId);
    if (consent?.withdrawnAt && consent.withdrawnAt >= meeting.startedAt) {
      return { status: 'completed', reason: 'consent_withdrawn' };
    }
    return null;
  }

  /** Marks the call over first, so no new token is issued, then disconnects. */
  private async finish(
    meeting: Meeting,
    status: MeetingStatus,
    reason: MeetingEndReason,
    actorId: string | null,
    context: MeetingRequestContext,
    extra: { patientId?: string } = {},
  ): Promise<void> {
    const ended = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.meeting.updateMany({
        where: { id: meeting.id, status: 'in_progress' },
        data: { status, endReason: reason, endedAt: new Date() },
      });
      if (count === 0) return false;
      await this.audit.write(
        {
          actorId,
          action: 'meeting.end',
          resourceType: 'meeting',
          resourceId: meeting.id,
          patientId: extra.patientId,
          organizationId: meeting.organizationId,
          clinicLocationId: meeting.clinicLocationId,
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          result: 'success',
          reason,
          sourceModule: 'meetings',
          afterRedacted: { appointmentId: meeting.appointmentId },
        },
        tx,
      );
      return true;
    });
    // Read again: the call may have moved to another room meanwhile.
    if (ended) {
      await this.closeRoom(
        await this.prisma.meeting.findUniqueOrThrow({ where: { id: meeting.id } }),
      );
    }
  }

  async loadAsHost(
    principal: AuthenticatedPrincipal,
    meetingId: string,
    context: MeetingRequestContext,
  ) {
    const loaded = await this.load(principal, 'admin', meetingId, context);
    this.assertHost(loaded.role);
    return loaded;
  }

  private assertHost(role: MeetingRole): void {
    if (role !== MeetingRole.host) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ bác sĩ chủ trì cuộc gọi mới thực hiện được việc này.',
      );
    }
  }

  async load(
    principal: AuthenticatedPrincipal,
    portal: PortalId,
    meetingId: string,
    context: MeetingRequestContext,
  ) {
    this.access.assertCaller(principal, portal);
    const meeting = await this.prisma.meeting.findUnique({ where: { id: meetingId } });
    if (!meeting) {
      await this.access.recordDenial(principal.userId, context, 'not_found', { meetingId });
      throw new NotFoundAppError(MEETING_NOT_FOUND);
    }
    try {
      const { appointment, role } = await this.access.authorize(
        principal,
        portal,
        meeting.appointmentId,
        context,
        meetingId,
      );
      return { meeting, appointment, role };
    } catch (error) {
      // Same answer as for an unknown id, so meeting ids cannot be probed.
      if (error instanceof NotFoundAppError) throw new NotFoundAppError(MEETING_NOT_FOUND);
      throw error;
    }
  }

  /** Why this seat cannot be given a credential right now; null when it can. */
  async joinBlock(
    meeting: Meeting,
    appointment: MeetingAppointment,
    role: MeetingRole,
  ): Promise<AppError | null> {
    if (meeting.status !== 'in_progress' || meeting.expiresAt <= new Date()) {
      return new ConflictAppError('MEETING_ENDED', ERROR_CATALOG.MEETING_ENDED.message);
    }
    if (appointment.mode !== 'video' || appointment.status !== 'upcoming') {
      return new ConflictAppError(
        'MEETING_NOT_AVAILABLE',
        UNAVAILABLE_MESSAGES.appointment_not_active,
      );
    }
    if (role === MeetingRole.patient && !(await this.hasConsent(appointment.patientId))) {
      return new ForbiddenAppError(
        'MEETING_CONSENT_REQUIRED',
        ERROR_CATALOG.MEETING_CONSENT_REQUIRED.message,
      );
    }
    if (role === MeetingRole.clinician && !(await this.hasGroupConsent(appointment.patientId))) {
      return new ConflictAppError(
        'MEETING_GROUP_CONSENT_REQUIRED',
        ERROR_CATALOG.MEETING_GROUP_CONSENT_REQUIRED.message,
      );
    }
    return null;
  }

  private running(appointmentId: string) {
    return this.prisma.meeting.findFirst({
      where: { appointmentId, status: 'in_progress' },
    });
  }

  private block(appointment: MeetingAppointment, now: Date): MeetingUnavailableReason | null {
    if (!this.provider.enabled) return 'disabled';
    const reason = appointmentBlock(appointment, now);
    if (reason) return reason;
    return appointment.patient.userId ? null : 'patient_has_no_account';
  }

  get enabled(): boolean {
    return this.provider.enabled;
  }

  assertEnabled(): void {
    if (!this.provider.enabled) {
      throw new AppError('MEETING_NOT_CONFIGURED', ERROR_CATALOG.MEETING_NOT_CONFIGURED.message);
    }
  }

  private consentOf(patientId: string) {
    return this.prisma.consent.findUnique({
      where: { patientId_type: { patientId, type: TELEMEDICINE_CONSENT } },
    });
  }

  private async hasConsent(patientId: string): Promise<boolean> {
    const consent = await this.consentOf(patientId);
    return !!consent?.granted && !consent.withdrawnAt;
  }

  /** Consent to a wording that says other medical staff may be in the call. */
  async hasGroupConsent(patientId: string): Promise<boolean> {
    const consent = await this.consentOf(patientId);
    return (
      !!consent?.granted &&
      !consent.withdrawnAt &&
      GROUP_CONSENT_VERSIONS.includes(consent.policyVersion)
    );
  }

  private record(
    action: string,
    meeting: Meeting,
    patientId: string,
    principal: AuthenticatedPrincipal,
    context: MeetingRequestContext,
    tx?: Prisma.TransactionClient,
    outcome: { result: 'success' | 'denied'; reason?: string } = { result: 'success' },
  ) {
    return this.audit.write(
      {
        actorId: principal.userId,
        action,
        resourceType: 'meeting',
        resourceId: meeting.id,
        patientId,
        organizationId: meeting.organizationId,
        clinicLocationId: meeting.clinicLocationId,
        requestId: context.requestId,
        ip: context.ip,
        userAgent: context.userAgent,
        result: outcome.result,
        reason: outcome.reason,
        sourceModule: 'meetings',
        afterRedacted: { appointmentId: meeting.appointmentId },
      },
      tx,
    );
  }
}
