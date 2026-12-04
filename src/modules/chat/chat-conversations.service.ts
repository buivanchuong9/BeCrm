import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatConversation, ChatConversationStatus, Prisma, UserRole } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { AppConfiguration } from '../../core/configuration/configuration';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { decodeCursor, toCursorPage } from '../../core/pagination/pagination.util';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { avatarUrls } from '../../core/storage/avatar-urls';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import {
  CARE_APPOINTMENT_STATUSES,
  CHAT_STAFF_ROLES,
  ChatAccessService,
} from './chat-access.service';
import { ChatRealtimeService } from './chat-realtime.service';
import { assertAppointmentOpen, clearedColumn, expiryCutoff, isOver } from './chat-rules';
import { ChatRequestContext } from './chat.types';
import { ListInboxQuery, StartConversationRequest } from './dto/chat.dto';

const PREVIEW_LENGTH = 140;

const SUMMARY_INCLUDE = {
  patient: {
    select: {
      id: true,
      code: true,
      name: true,
      dob: true,
      gender: true,
      user: { select: { id: true, avatarFileId: true } },
    },
  },
  organization: { select: { id: true, name: true } },
  appointment: { select: { startAt: true, status: true } },
  assignedStaff: { select: { id: true, displayName: true, avatarFileId: true } },
} satisfies Prisma.ChatConversationInclude;

type Summary = Prisma.ChatConversationGetPayload<{ include: typeof SUMMARY_INCLUDE }>;

@Injectable()
export class ChatConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly realtime: ChatRealtimeService,
    private readonly storage: ObjectStorageService,
  ) {}

  // ---- patient --------------------------------------------------------

  /** Clinics the patient has a care relationship with, and so may write to. */
  async eligibleClinics(principal: AuthenticatedPrincipal) {
    this.access.assertPortal(principal, 'user');
    this.access.assertNotPlatformAdmin(principal);
    const relationship = await this.careRelationship(principal.userId);
    return {
      data: relationship
        ? [{ organizationId: relationship.organizationId, name: relationship.organizationName }]
        : [],
    };
  }

  async listMine(principal: AuthenticatedPrincipal) {
    this.access.assertPortal(principal, 'user');
    const rows = await this.prisma.chatConversation.findMany({
      where: { AND: [this.access.scope(principal), { patientHidden: false }] },
      include: SUMMARY_INCLUDE,
      orderBy: { lastMessageAt: 'desc' },
    });
    const ids = rows.map((row) => row.id);
    const unread = await this.unreadCounts(principal, ids);
    const previews = await this.lastMessagePreviews(principal, ids);
    const avatars = await this.peopleAvatars(rows);
    return { data: rows.map((row) => this.toSummary(row, unread, previews, avatars, principal)) };
  }

  /** Appointments whose conversation the patient deleted and nothing new has arrived in. */
  async hiddenAppointments(principal: AuthenticatedPrincipal) {
    this.access.assertPortal(principal, 'user');
    const rows = await this.prisma.chatConversation.findMany({
      where: {
        AND: [this.access.scope(principal), { patientHidden: true, appointmentId: { not: null } }],
      },
      select: { appointmentId: true },
    });
    return { data: { appointmentIds: rows.map((row) => row.appointmentId!) } };
  }

  /** Returns the patient's conversation for an appointment (or the general one
   * with the clinic), creating it when there is none yet. */
  async getOrCreate(
    principal: AuthenticatedPrincipal,
    { organizationId, appointmentId }: StartConversationRequest,
    context: ChatRequestContext,
  ) {
    this.access.assertPortal(principal, 'user');
    const mine = {
      AND: [{ organizationId, appointmentId: appointmentId ?? null }, this.access.scope(principal)],
    };
    const existing = await this.prisma.chatConversation.findFirst({ where: mine });
    if (existing) {
      // Opening it again brings back a conversation the patient had deleted.
      if (existing.patientHidden) {
        await this.prisma.chatConversation.update({
          where: { id: existing.id },
          data: { patientHidden: false },
        });
      }
      return this.detail(principal, existing.id);
    }

    // Someone else's appointment looks exactly like one that does not exist.
    const appointment = appointmentId
      ? await this.prisma.appointment.findFirst({
          where: { id: appointmentId, organizationId, patient: { userId: principal.userId } },
          select: {
            id: true,
            clinicLocationId: true,
            doctorId: true,
            startAt: true,
            status: true,
            encounter: { select: { id: true } },
          },
        })
      : null;
    if (appointmentId && !appointment) {
      throw new NotFoundAppError('Không tìm thấy lịch hẹn.', 'APPOINTMENT_NOT_FOUND');
    }

    assertAppointmentOpen(appointment);

    const relationship = await this.careRelationship(principal.userId);
    if (!relationship || relationship.organizationId !== organizationId) {
      throw new ForbiddenAppError(
        'CHAT_CARE_RELATIONSHIP_REQUIRED',
        'Bạn cần có lịch hẹn hoặc lượt khám tại phòng khám trước khi nhắn tin.',
      );
    }
    try {
      await this.prisma.$transaction(async (tx) => {
        const created = await tx.chatConversation.create({
          data: {
            patientId: relationship.patientId,
            organizationId,
            clinicLocationId: appointment
              ? appointment.clinicLocationId
              : relationship.clinicLocationId,
            appointmentId: appointment?.id ?? null,
            // The appointment's doctor answers it.
            assignedStaffId: appointment?.doctorId ?? null,
            encounterId: appointment
              ? (appointment.encounter?.id ?? null)
              : relationship.encounterId,
            lastMessageAt: new Date(),
          },
        });
        await this.record(principal, created, 'chat.conversation.create', context, tx);
      });
    } catch (error) {
      // Two tabs asked at once: the unique index keeps one.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
        throw error;
      }
    }
    const conversation = await this.prisma.chatConversation.findFirstOrThrow({ where: mine });
    return this.detail(principal, conversation.id);
  }

  private async careRelationship(userId: string) {
    const patient = await this.prisma.patient.findUnique({
      where: { userId },
      select: { id: true, organizationId: true, organization: { select: { name: true } } },
    });
    if (!patient) return null;
    const scope = { patientId: patient.id, organizationId: patient.organizationId };
    const [appointment, encounter] = await Promise.all([
      this.prisma.appointment.findFirst({
        where: { ...scope, status: { in: CARE_APPOINTMENT_STATUSES } },
        orderBy: { startAt: 'desc' },
        select: { id: true, clinicLocationId: true },
      }),
      this.prisma.medicalEncounter.findFirst({
        where: scope,
        orderBy: { createdAt: 'desc' },
        select: { id: true, clinicLocationId: true },
      }),
    ]);
    if (!appointment && !encounter) return null;
    return {
      patientId: patient.id,
      organizationId: patient.organizationId,
      organizationName: patient.organization.name,
      clinicLocationId: appointment?.clinicLocationId ?? encounter?.clinicLocationId ?? null,
      encounterId: encounter?.id ?? null,
    };
  }

  // ---- staff inbox ----------------------------------------------------

  async inbox(principal: AuthenticatedPrincipal, query: ListInboxQuery) {
    this.access.assertPortal(principal, 'admin');
    const filters: Prisma.ChatConversationWhereInput[] = [
      this.access.scope(principal),
      { clinicHidden: false },
    ];
    // An expired or cancelled appointment's conversation counts as closed, whatever is stored.
    const expired: Prisma.ChatConversationWhereInput = {
      appointment: {
        is: { OR: [{ startAt: { lt: expiryCutoff() } }, { status: { in: ['cancelled', 'rejected'] } }] },
      },
    };
    if (query.status === 'closed') filters.push({ OR: [{ status: 'closed' }, expired] });
    else if (query.status) filters.push({ status: query.status }, { NOT: expired });
    if (query.unread !== undefined) {
      const ids = await this.unreadConversationIds(principal);
      filters.push({ id: query.unread ? { in: ids } : { notIn: ids } });
    }
    if (query.cursor) {
      const cursor = decodeCursor(query.cursor);
      const at = cursor ? new Date(cursor.v) : null;
      if (!cursor || !at || Number.isNaN(at.getTime())) {
        throw new ValidationAppError([
          {
            field: 'cursor',
            code: 'VALIDATION_ERROR',
            message: 'Con trỏ phân trang không hợp lệ.',
          },
        ]);
      }
      filters.push({
        OR: [{ lastMessageAt: { lt: at } }, { lastMessageAt: at, id: { lt: cursor.id } }],
      });
    }
    const rows = await this.prisma.chatConversation.findMany({
      where: { AND: filters },
      include: SUMMARY_INCLUDE,
      orderBy: [{ lastMessageAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });
    const page = toCursorPage(rows, query.limit, (row) => row.lastMessageAt.toISOString());
    const ids = page.data.map((row) => row.id);
    const unread = await this.unreadCounts(principal, ids);
    const previews = await this.lastMessagePreviews(principal, ids);
    const avatars = await this.peopleAvatars(page.data);
    return {
      data: {
        items: page.data.map((row) => this.toSummary(row, unread, previews, avatars, principal)),
        nextCursor: page.meta.nextCursor,
      },
    };
  }

  async claim(principal: AuthenticatedPrincipal, id: string, context: ChatRequestContext) {
    this.access.assertPortal(principal, 'admin');
    const conversation = await this.access.loadVisible(principal, id);
    this.access.senderRole(principal, conversation.organizationId);
    if (conversation.assignedStaffId !== principal.userId) {
      await this.prisma.$transaction(async (tx) => {
        // The null match makes sure only one of two concurrent claims wins.
        const { count } = await tx.chatConversation.updateMany({
          where: { id, assignedStaffId: null },
          data: { assignedStaffId: principal.userId },
        });
        if (count !== 1) {
          throw new ConflictAppError(
            'CHAT_ALREADY_CLAIMED',
            'Hội thoại đã có người khác tiếp nhận.',
          );
        }
        await this.record(principal, conversation, 'chat.conversation.claim', context, tx);
      });
      await this.realtime.publish(id, { type: 'changed' });
    }
    return this.detail(principal, id);
  }

  async transferTargets(principal: AuthenticatedPrincipal, id: string) {
    this.access.assertPortal(principal, 'admin');
    const conversation = await this.access.loadVisible(principal, id);
    this.assertManages(principal, conversation);
    const users = await this.prisma.user.findMany({
      where: this.eligibleStaff(conversation),
      select: { id: true, displayName: true },
      orderBy: { displayName: 'asc' },
      take: 200,
    });
    return { data: users.filter((user) => user.id !== conversation.assignedStaffId) };
  }

  async transfer(
    principal: AuthenticatedPrincipal,
    id: string,
    staffUserId: string,
    context: ChatRequestContext,
  ) {
    this.access.assertPortal(principal, 'admin');
    const conversation = await this.access.loadVisible(principal, id);
    this.assertManages(principal, conversation);
    const target = await this.prisma.user.findFirst({
      where: { AND: [{ id: staffUserId }, this.eligibleStaff(conversation)] },
      select: { id: true },
    });
    if (!target)
      throw new NotFoundAppError('Không tìm thấy nhân viên nhận hội thoại tại phòng khám này.');
    await this.prisma.$transaction(async (tx) => {
      await tx.chatConversation.update({ where: { id }, data: { assignedStaffId: target.id } });
      await this.record(principal, conversation, 'chat.conversation.transfer', context, tx, {
        from: conversation.assignedStaffId,
        to: target.id,
      });
    });
    await this.realtime.publish(id, { type: 'changed' });
    // The caller may have just given up its own access, so nothing is read back.
    return { data: { id, assignedStaffId: target.id } };
  }

  async setClosed(
    principal: AuthenticatedPrincipal,
    id: string,
    closed: boolean,
    context: ChatRequestContext,
  ) {
    this.access.assertPortal(principal, 'admin');
    const conversation = await this.access.loadVisible(principal, id);
    this.assertManages(principal, conversation);
    if (!closed && conversation.appointmentId) {
      const appointment = await this.prisma.appointment.findUnique({
        where: { id: conversation.appointmentId },
        select: { startAt: true, status: true },
      });
      assertAppointmentOpen(appointment);
    }
    if ((conversation.status === 'closed') === closed) {
      throw new ConflictAppError(
        'INVALID_STATE_TRANSITION',
        closed ? 'Hội thoại đã đóng.' : 'Hội thoại đang mở.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      let status: ChatConversationStatus = 'closed';
      if (!closed) {
        const last = await tx.chatMessage.findFirst({
          where: { conversationId: id },
          orderBy: { seq: 'desc' },
          select: { senderRole: true },
        });
        status = !last
          ? 'open'
          : last.senderRole === 'patient'
            ? 'waiting_staff'
            : 'waiting_patient';
      }
      await tx.chatConversation.update({ where: { id }, data: { status } });
      const action = closed ? 'chat.conversation.close' : 'chat.conversation.reopen';
      await this.record(principal, conversation, action, context, tx);
    });
    await this.realtime.publish(id, { type: 'changed' });
    return this.detail(principal, id);
  }

  /** Hides the conversation from the caller's side only. Nothing is erased. */
  async remove(principal: AuthenticatedPrincipal, id: string, context: ChatRequestContext) {
    const conversation = await this.access.loadVisible(principal, id);
    const patient = principal.portal === 'user';
    if (!patient) this.assertManages(principal, conversation);
    await this.prisma.$transaction(async (tx) => {
      // Read under the row lock: a message arriving meanwhile is not swallowed.
      const { lastSeq } = await tx.chatConversation.update({
        where: { id },
        data: patient ? { patientHidden: true } : { clinicHidden: true },
        select: { lastSeq: true },
      });
      await tx.chatConversation.update({
        where: { id },
        data: patient ? { patientClearedSeq: lastSeq } : { clinicClearedSeq: lastSeq },
      });
      await this.record(principal, conversation, 'chat.conversation.delete', context, tx, {
        side: patient ? 'patient' : 'clinic',
        throughSeq: lastSeq,
      });
    });
    await this.realtime.publish(id, { type: 'changed' });
    return { data: { id } };
  }

  /** The assignee runs the conversation; a medical administrator may step in. */
  private assertManages(principal: AuthenticatedPrincipal, conversation: ChatConversation): void {
    if (
      conversation.assignedStaffId !== principal.userId &&
      !this.access.isSupervisor(principal, conversation.organizationId)
    ) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ người đang phụ trách hoặc quản lý chuyên môn mới được thực hiện thao tác này.',
      );
    }
  }

  private eligibleStaff(conversation: ChatConversation): Prisma.UserWhereInput {
    const now = new Date();
    return {
      status: 'active',
      memberships: {
        some: {
          organizationId: conversation.organizationId,
          role: { in: [...CHAT_STAFF_ROLES] },
          status: 'active',
          startsAt: { lte: now },
          AND: [
            { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
            conversation.clinicLocationId
              ? {
                  OR: [
                    { clinicLocationId: null },
                    { clinicLocationId: conversation.clinicLocationId },
                  ],
                }
              : {},
          ],
        },
      },
      // They could not read it anyway.
      NOT: { memberships: { some: { role: UserRole.super_administrator, status: 'active' } } },
    };
  }

  // ---- shared ---------------------------------------------------------

  async detail(principal: AuthenticatedPrincipal, id: string) {
    const row = await this.prisma.chatConversation.findFirst({
      where: { AND: [{ id }, this.access.scope(principal)] },
      include: SUMMARY_INCLUDE,
    });
    if (!row) throw new NotFoundAppError('Không tìm thấy hội thoại.');
    const unread = await this.unreadCounts(principal, [row.id]);
    const previews = await this.lastMessagePreviews(principal, [row.id]);
    const avatars = await this.peopleAvatars([row]);
    const summary = this.toSummary(row, unread, previews, avatars, principal);
    const manages =
      principal.portal === 'admin' &&
      (row.assignedStaffId === principal.userId ||
        this.access.isSupervisor(principal, row.organizationId));
    return {
      data: {
        ...summary,
        canManage: manages,
        workingHours: row.assignedStaffId
          ? await this.workingHours(row.assignedStaffId, row.organizationId)
          : [],
        expectedResponseHours: this.config.get('chat', { infer: true }).expectedResponseHours,
      },
    };
  }

  private async workingHours(userId: string, organizationId: string) {
    const today = new Date(new Date().toISOString().slice(0, 10));
    const rows = await this.prisma.practitionerSchedule.findMany({
      where: {
        active: true,
        effectiveFrom: { lte: today },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: today } }],
        assignment: { practitionerUserId: userId, organizationId, active: true },
      },
      select: { dayOfWeek: true, startMinute: true, endMinute: true },
      orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }],
    });
    return rows;
  }

  /** Avatars of the assignees and patients, by user id. */
  private peopleAvatars(rows: Summary[]) {
    return avatarUrls(
      this.prisma,
      this.storage,
      rows.flatMap((row) =>
        [row.assignedStaff, row.patient.user].flatMap((person) => (person ? [person] : [])),
      ),
    );
  }

  private toSummary(
    row: Summary,
    unread: Map<string, number>,
    previews: Map<string, string>,
    avatars: Map<string, string>,
    principal: AuthenticatedPrincipal,
  ) {
    const base = {
      id: row.id,
      status: isOver(row.appointment) ? ('closed' as const) : row.status,
      lastSeq: row.lastSeq,
      lastMessageAt: row.lastMessageAt.toISOString(),
      unreadCount: unread.get(row.id) ?? 0,
      clinic: row.organization,
      assignedStaff: row.assignedStaff
        ? {
            id: row.assignedStaff.id,
            name: row.assignedStaff.displayName,
            avatarUrl: avatars.get(row.assignedStaff.id) ?? null,
          }
        : null,
      appointment: row.appointmentId ? { id: row.appointmentId } : null,
      lastMessagePreview: previews.get(row.id) ?? null,
    };
    if (principal.portal === 'user') return base;
    // Minimal identification for staff; the full record stays behind its own access rules.
    return {
      ...base,
      assignedToMe: row.assignedStaffId === principal.userId,
      patient: {
        id: row.patient.id,
        code: row.patient.code,
        name: row.patient.name,
        dob: row.patient.dob.toISOString().slice(0, 10),
        gender: row.patient.gender,
        avatarUrl: (row.patient.user && avatars.get(row.patient.user.id)) ?? null,
      },
    };
  }

  /** The newest message that was not removed, shortened, per conversation. */
  private async lastMessagePreviews(
    principal: AuthenticatedPrincipal,
    ids: string[],
  ): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<Array<{ id: string; body: string }>>`
      SELECT DISTINCT ON (m.conversation_id) m.conversation_id AS id, LEFT(m.body, ${PREVIEW_LENGTH}::int) AS body
      FROM messages m
      JOIN conversations c ON c.id = m.conversation_id
      WHERE m.conversation_id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
        AND m.deleted_at IS NULL
        AND m.seq > ${clearedColumn(principal)}
      ORDER BY m.conversation_id, m.seq DESC`;
    // Only a message with attachments may have an empty body.
    return new Map(rows.map((row) => [row.id, row.body || 'Đã gửi tệp đính kèm']));
  }

  /** Messages from someone else past the caller's read position, per conversation. */
  private async unreadCounts(
    principal: AuthenticatedPrincipal,
    ids: string[],
  ): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const { userId } = principal;
    const rows = await this.prisma.$queryRaw<Array<{ id: string; unread: number }>>`
      SELECT m.conversation_id AS id, COUNT(*)::int AS unread
      FROM messages m
      JOIN conversations c ON c.id = m.conversation_id
      LEFT JOIN conversation_participants p
        ON p.conversation_id = m.conversation_id AND p.user_id = ${userId}::uuid
      WHERE m.seq > ${clearedColumn(principal)} AND m.conversation_id IN (${Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`))})
        AND m.sender_id <> ${userId}::uuid
        AND m.deleted_at IS NULL
        AND m.seq > COALESCE(p.last_read_seq, 0)
      GROUP BY m.conversation_id`;
    return new Map(rows.map((row) => [row.id, row.unread]));
  }

  /** Candidates only: the caller's visibility filter is still applied to them. */
  private async unreadConversationIds(principal: AuthenticatedPrincipal): Promise<string[]> {
    const organizations = [...new Set(principal.memberships.map((m) => m.organizationId))];
    const userId = principal.userId;
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT DISTINCT m.conversation_id AS id
      FROM messages m
      JOIN conversations c ON c.id = m.conversation_id
      LEFT JOIN conversation_participants p
        ON p.conversation_id = m.conversation_id AND p.user_id = ${userId}::uuid
      WHERE m.seq > c.clinic_cleared_seq AND c.organization_id IN (${Prisma.join(organizations.map((id) => Prisma.sql`${id}::uuid`))})
        AND m.sender_id <> ${userId}::uuid
        AND m.deleted_at IS NULL
        AND m.seq > COALESCE(p.last_read_seq, 0)`;
    return rows.map((row) => row.id);
  }

  private record(
    principal: AuthenticatedPrincipal,
    conversation: ChatConversation,
    action: string,
    context: ChatRequestContext,
    tx: Prisma.TransactionClient,
    detail?: Prisma.InputJsonValue,
  ) {
    return this.audit.write(
      {
        actorId: principal.userId,
        action,
        resourceType: 'chat_conversation',
        resourceId: conversation.id,
        patientId: conversation.patientId,
        organizationId: conversation.organizationId,
        requestId: context.requestId ?? null,
        ip: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        result: 'success',
        sourceModule: 'chat',
        ...(detail ? { afterRedacted: detail } : {}),
      },
      tx,
    );
  }
}
