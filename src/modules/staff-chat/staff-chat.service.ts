import { Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { detectDocument, documentName } from '../chat/chat-document';
import { processChatImage, STORED_MIME } from '../chat/chat-image';
import { CHAT_STAFF_ROLES, ChatAccessService } from '../chat/chat-access.service';
import { normalizeBody } from '../chat/chat-messages.service';
import { CreateGroupRequest, GroupMessageRequest } from './staff-chat.dto';

const GROUP_ROLES: UserRole[] = [...CHAT_STAFF_ROLES, UserRole.super_administrator];
const PAGE = 100;
const noGroup = () => new NotFoundAppError('Không tìm thấy nhóm.');

/**
 * Staff-only group chat. Access needs both an accepted membership of the group and,
 * right now, a group role in the group's clinic. The platform administrator (the
 * hospital director) may be invited like anyone else; patient conversations stay
 * closed to that role (see ChatAccessService).
 */
@Injectable()
export class StaffChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorageService,
  ) {}

  /**
   * Organisations whose codes differ only by letter case are the same hospital
   * (production holds both `DERMAHEALTH` and `dermahealth`). Group chat treats
   * them as one; nothing else does.
   */
  private async sameHospital(organizationIds: string[]) {
    const all = await this.prisma.organization.findMany({
      select: { id: true, name: true, code: true },
      orderBy: { code: 'asc' },
    });
    const codes = new Set(
      all.filter((o) => organizationIds.includes(o.id)).map((o) => o.code.toLowerCase()),
    );
    return all.filter((o) => codes.has(o.code.toLowerCase()));
  }

  /** Clinics open to the caller because they currently hold a chat staff role there. */
  private async clinics(principal: AuthenticatedPrincipal) {
    this.access.assertPortal(principal, 'admin');
    const ids = principal.memberships
      .filter((m) => GROUP_ROLES.includes(m.role))
      .map((m) => m.organizationId);
    if (ids.length === 0) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Vai trò của bạn không được dùng chat nội bộ.');
    }
    return this.sameHospital(ids);
  }

  private async clinicIds(principal: AuthenticatedPrincipal): Promise<string[]> {
    return (await this.clinics(principal)).map((o) => o.id);
  }

  /** A group the caller may not see looks like one that does not exist. */
  private async membership(principal: AuthenticatedPrincipal, groupId: string, accepted = true) {
    const row = await this.prisma.staffGroupMember.findFirst({
      where: {
        groupId,
        userId: principal.userId,
        acceptedAt: accepted ? { not: null } : null,
        group: { organizationId: { in: await this.clinicIds(principal) } },
      },
      include: { group: true },
    });
    if (!row) throw noGroup();
    return row;
  }

  async overview(principal: AuthenticatedPrincipal) {
    const open = await this.clinics(principal);
    const clinicIds = open.map((o) => o.id);
    const mine = await this.prisma.staffGroupMember.findMany({
      where: { userId: principal.userId, group: { organizationId: { in: clinicIds } } },
      include: { group: true },
      orderBy: { group: { createdAt: 'desc' } },
    });
    const inviters = await this.names(mine.filter((m) => !m.acceptedAt).map((m) => m.invitedBy));
    // One entry per hospital, so nobody has to choose between two identical names.
    const clinics = [...new Map(open.map((o) => [o.code.toLowerCase(), o])).values()];
    const groups = await Promise.all(
      mine
        .filter((m) => m.acceptedAt)
        .map(async (m) => {
          const unread = {
            groupId: m.groupId,
            seq: { gt: m.lastReadSeq },
            senderId: { not: principal.userId },
          };
          const [unreadCount, mentions] = await Promise.all([
            this.prisma.staffGroupMessage.count({ where: unread }),
            this.prisma.staffGroupMessage.count({
              where: { ...unread, mentionIds: { has: principal.userId } },
            }),
          ]);
          return { id: m.groupId, name: m.group.name, unreadCount, mentioned: mentions > 0 };
        }),
    );
    return {
      data: {
        clinics,
        groups,
        invitations: mine
          .filter((m) => !m.acceptedAt)
          .map((m) => ({
            groupId: m.groupId,
            name: m.group.name,
            invitedBy: inviters.get(m.invitedBy) ?? null,
          })),
      },
    };
  }

  async create(principal: AuthenticatedPrincipal, dto: CreateGroupRequest) {
    if (!(await this.clinicIds(principal)).includes(dto.organizationId)) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không thuộc phòng khám này.');
    }
    const name = dto.name.trim();
    if (!name) {
      throw new ValidationAppError([
        { field: 'name', code: 'VALIDATION_ERROR', message: 'Nhóm cần có tên.' },
      ]);
    }
    const group = await this.prisma.staffGroup.create({
      data: {
        organizationId: dto.organizationId,
        name,
        createdBy: principal.userId,
        members: {
          create: { userId: principal.userId, invitedBy: principal.userId, acceptedAt: new Date() },
        },
      },
    });
    await this.record(principal, group, 'chat.group.create');
    return { data: { id: group.id, name: group.name } };
  }

  async detail(principal: AuthenticatedPrincipal, groupId: string) {
    const { group } = await this.membership(principal, groupId);
    const members = await this.prisma.staffGroupMember.findMany({ where: { groupId } });
    const people = await this.people(members.map((m) => m.userId));
    return {
      data: {
        id: group.id,
        name: group.name,
        members: members.map((m) => ({
          id: m.userId,
          displayName: people.get(m.userId)?.displayName ?? '',
          avatarUrl: people.get(m.userId)?.avatarUrl ?? null,
          accepted: m.acceptedAt !== null,
          me: m.userId === principal.userId,
        })),
      },
    };
  }

  /** Colleagues who can still be invited, for the picker. */
  async candidates(principal: AuthenticatedPrincipal, groupId: string) {
    const { group } = await this.membership(principal, groupId);
    const already = await this.prisma.staffGroupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });
    const users = await this.prisma.user.findMany({
      where: {
        ...(await this.invitable(group.organizationId)),
        id: { notIn: already.map((m) => m.userId) },
      },
      select: { id: true, email: true },
      orderBy: { displayName: 'asc' },
      take: 500,
    });
    const people = await this.people(users.map((u) => u.id));
    return {
      data: users.map((u) => ({
        id: u.id,
        email: u.email,
        displayName: people.get(u.id)?.displayName ?? '',
        avatarUrl: people.get(u.id)?.avatarUrl ?? null,
      })),
    };
  }

  /** Active accounts holding a group role in the group's hospital right now. */
  private async invitable(organizationId: string): Promise<Prisma.UserWhereInput> {
    const clinics = await this.sameHospital([organizationId]);
    const now = new Date();
    return {
      status: 'active',
      memberships: {
        some: {
          organizationId: { in: clinics.map((o) => o.id) },
          role: { in: GROUP_ROLES },
          status: 'active',
          startsAt: { lte: now },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
      },
    };
  }

  async invite(principal: AuthenticatedPrincipal, groupId: string, email: string) {
    const { group } = await this.membership(principal, groupId);
    const user = await this.prisma.user.findFirst({
      where: {
        email: email.trim().toLowerCase(),
        ...(await this.invitable(group.organizationId)),
      },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundAppError(
        'Không có bác sĩ hoặc nhân viên nào của phòng khám dùng email này.',
      );
    }
    try {
      await this.prisma.staffGroupMember.create({
        data: { groupId, userId: user.id, invitedBy: principal.userId },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictAppError('CONFLICT', 'Người này đã ở trong nhóm hoặc đã được mời.');
      }
      throw error;
    }
    await this.record(principal, group, 'chat.group.invite', { invitee: user.id });
    return { data: { ok: true } };
  }

  async accept(principal: AuthenticatedPrincipal, groupId: string) {
    const { group } = await this.membership(principal, groupId, false);
    await this.prisma.staffGroupMember.update({
      where: { groupId_userId: { groupId, userId: principal.userId } },
      // History before joining is not counted as unread.
      data: { acceptedAt: new Date(), lastReadSeq: group.lastSeq },
    });
    await this.record(principal, group, 'chat.group.accept');
    return { data: { id: groupId } };
  }

  /** Declines an invitation, or leaves a group already joined. */
  async leave(principal: AuthenticatedPrincipal, groupId: string) {
    await this.clinicIds(principal);
    const row = await this.prisma.staffGroupMember.findUnique({
      where: { groupId_userId: { groupId, userId: principal.userId } },
      include: { group: true },
    });
    if (!row) throw noGroup();
    await this.prisma.staffGroupMember.delete({
      where: { groupId_userId: { groupId, userId: principal.userId } },
    });
    await this.record(principal, row.group, 'chat.group.leave');
    return { data: { ok: true } };
  }

  async messages(principal: AuthenticatedPrincipal, groupId: string, afterSeq: number) {
    await this.membership(principal, groupId);
    const rows = await this.prisma.staffGroupMessage.findMany({
      where: { groupId, seq: { gt: afterSeq } },
      orderBy: { seq: 'asc' },
      take: PAGE + 1,
    });
    return {
      data: {
        items: await this.present(principal, rows.slice(0, PAGE)),
        hasMore: rows.length > PAGE,
        pinned: await this.present(
          principal,
          await this.prisma.staffGroupMessage.findMany({
            where: { groupId, pinnedAt: { not: null } },
            orderBy: { pinnedAt: 'desc' },
            take: 20,
          }),
        ),
      },
    };
  }

  async send(principal: AuthenticatedPrincipal, groupId: string, dto: GroupMessageRequest) {
    await this.membership(principal, groupId);
    const body = normalizeBody(dto.body);
    if (!body) {
      throw new ValidationAppError([
        { field: 'body', code: 'VALIDATION_ERROR', message: 'Tin nhắn cần có nội dung.' },
      ]);
    }
    // Only people who are actually in the group can be tagged.
    const mentioned = await this.prisma.staffGroupMember.findMany({
      where: { groupId, userId: { in: dto.mentionIds ?? [] }, acceptedAt: { not: null } },
      select: { userId: true },
    });
    const replyToId = dto.replyToId ?? null;
    // Never quote a message from another group.
    if (
      replyToId &&
      !(await this.prisma.staffGroupMessage.count({ where: { id: replyToId, groupId } }))
    ) {
      throw new NotFoundAppError('Không tìm thấy tin nhắn được trả lời.');
    }
    const key = { groupId_clientMessageId: { groupId, clientMessageId: dto.clientMessageId } };
    const existing = () => this.prisma.staffGroupMessage.findUnique({ where: key });
    let row = await existing();
    if (!row) {
      try {
        row = await this.prisma.$transaction(async (tx) => {
          // The row lock on the group serialises senders; a rollback returns the number.
          const { lastSeq } = await tx.staffGroup.update({
            where: { id: groupId },
            data: { lastSeq: { increment: 1 } },
          });
          return tx.staffGroupMessage.create({
            data: {
              groupId,
              seq: lastSeq,
              senderId: principal.userId,
              body,
              mentionIds: mentioned.map((m) => m.userId),
              clientMessageId: dto.clientMessageId,
              replyToId,
            },
          });
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
          throw error;
        }
        row = await existing();
      }
    }
    if (
      !row ||
      row.senderId !== principal.userId ||
      row.body !== body ||
      row.replyToId !== replyToId
    ) {
      throw new ConflictAppError('CONFLICT', 'Mã tin nhắn này đã được dùng. Vui lòng gửi lại.');
    }
    const [message] = await this.present(principal, [row]);
    return { data: message };
  }

  /** One request stores the file and posts it as a message. */
  async sendFile(
    principal: AuthenticatedPrincipal,
    groupId: string,
    clientMessageId: string,
    file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    const { group } = await this.membership(principal, groupId);
    if (!file?.buffer?.length) {
      throw new ValidationAppError([
        { field: 'file', code: 'VALIDATION_ERROR', message: 'Cần chọn một tệp.' },
      ]);
    }
    const key = { groupId_clientMessageId: { groupId, clientMessageId } };
    let row = await this.prisma.staffGroupMessage.findUnique({ where: key });
    if (!row) {
      const doc = detectDocument(file.buffer);
      // Images are re-encoded, which drops camera and location data.
      const image = doc ? null : await processChatImage(file.buffer);
      const data = image ? image.data : file.buffer;
      const mime = doc ? doc.mime : STORED_MIME;
      const fileName = documentName(file.originalname, doc ? doc.ext : 'webp');
      const fileKey = `chat/${randomUUID()}.${doc ? doc.ext : 'webp'}`;
      await this.storage.putObject(fileKey, mime, data);
      try {
        row = await this.prisma.$transaction(async (tx) => {
          const { lastSeq } = await tx.staffGroup.update({
            where: { id: groupId },
            data: { lastSeq: { increment: 1 } },
          });
          return tx.staffGroupMessage.create({
            data: {
              groupId,
              seq: lastSeq,
              senderId: principal.userId,
              body: '',
              clientMessageId,
              fileName,
              fileMime: mime,
              fileSize: data.length,
              fileKey,
            },
          });
        });
      } catch (error) {
        await this.storage.deleteObject(fileKey);
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
          throw error;
        }
        row = await this.prisma.staffGroupMessage.findUnique({ where: key });
      }
      await this.record(principal, group, 'chat.group.file.upload');
    }
    if (!row || row.senderId !== principal.userId || !row.fileKey) {
      throw new ConflictAppError('CONFLICT', 'Mã tin nhắn này đã được dùng. Vui lòng gửi lại.');
    }
    const [message] = await this.present(principal, [row]);
    return { data: message };
  }

  async readFile(principal: AuthenticatedPrincipal, groupId: string, messageId: string) {
    const { group } = await this.membership(principal, groupId);
    const row = await this.prisma.staffGroupMessage.findFirst({
      where: { id: messageId, groupId, fileKey: { not: null } },
    });
    if (!row?.fileKey) throw new NotFoundAppError('Không tìm thấy tệp.');
    const bytes = Buffer.from(await this.storage.readObjectBytes(row.fileKey));
    await this.record(principal, group, 'chat.group.file.view', { messageId });
    return { bytes, mime: row.fileMime!, fileName: row.fileName! };
  }

  async pin(
    principal: AuthenticatedPrincipal,
    groupId: string,
    messageId: string,
    pinned: boolean,
  ) {
    await this.membership(principal, groupId);
    const { count } = await this.prisma.staffGroupMessage.updateMany({
      where: { id: messageId, groupId },
      data: { pinnedAt: pinned ? new Date() : null },
    });
    if (!count) throw new NotFoundAppError('Không tìm thấy tin nhắn.');
    return { data: { messageId, pinned } };
  }

  async read(principal: AuthenticatedPrincipal, groupId: string, lastReadSeq: number) {
    const { group } = await this.membership(principal, groupId);
    const value = Math.min(lastReadSeq, group.lastSeq);
    await this.prisma.staffGroupMember.updateMany({
      where: { groupId, userId: principal.userId, lastReadSeq: { lt: value } },
      data: { lastReadSeq: value },
    });
    return { data: { lastReadSeq: value } };
  }

  private async names(ids: string[]): Promise<Map<string, string>> {
    const users = ids.length
      ? await this.prisma.user.findMany({
          where: { id: { in: [...new Set(ids)] } },
          select: { id: true, displayName: true },
        })
      : [];
    return new Map(users.map((u) => [u.id, u.displayName]));
  }

  /** Names and signed avatar links; only the owner's own confirmed avatar counts. */
  private async people(ids: string[]) {
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, displayName: true, avatarFileId: true },
    });
    const uploads = await this.prisma.uploadObject.findMany({
      where: {
        id: { in: users.flatMap((u) => (u.avatarFileId ? [u.avatarFileId] : [])) },
        context: 'avatar',
        status: 'confirmed',
      },
    });
    return new Map(
      users.map((u) => {
        const file = uploads.find((f) => f.id === u.avatarFileId && f.ownerId === u.id);
        const avatarUrl = file ? this.storage.signApiDownload(file.id, file.storageKey) : null;
        return [u.id, { displayName: u.displayName, avatarUrl }];
      }),
    );
  }

  private async present(
    principal: AuthenticatedPrincipal,
    rows: Prisma.StaffGroupMessageGetPayload<object>[],
  ) {
    const quoted = await this.prisma.staffGroupMessage.findMany({
      where: { id: { in: rows.flatMap((r) => (r.replyToId ? [r.replyToId] : [])) } },
    });
    const names = await this.names([
      ...rows.flatMap((r) => [r.senderId, ...r.mentionIds]),
      ...quoted.map((q) => q.senderId),
    ]);
    const quote = (id: string | null) => {
      const q = quoted.find((item) => item.id === id);
      return q
        ? {
            seq: q.seq,
            senderName: names.get(q.senderId) ?? '',
            excerpt: (q.body || q.fileName || '').slice(0, 140),
          }
        : null;
    };
    return rows.map((r) => ({
      replyTo: quote(r.replyToId),
      id: r.id,
      seq: r.seq,
      mine: r.senderId === principal.userId,
      senderName: names.get(r.senderId) ?? '',
      body: r.body,
      file: r.fileKey ? { name: r.fileName!, mime: r.fileMime!, size: r.fileSize! } : null,
      mentions: r.mentionIds.map((id) => ({ id, displayName: names.get(id) ?? '' })),
      mentionsMe: r.mentionIds.includes(principal.userId),
      createdAt: r.createdAt.toISOString(),
    }));
  }

  private record(
    principal: AuthenticatedPrincipal,
    group: { id: string; organizationId: string },
    action: string,
    detail?: Prisma.InputJsonValue,
  ) {
    return this.audit.write({
      actorId: principal.userId,
      action,
      resourceType: 'staff_group',
      resourceId: group.id,
      organizationId: group.organizationId,
      result: 'success',
      sourceModule: 'chat',
      ...(detail ? { afterRedacted: detail } : {}),
    });
  }
}
