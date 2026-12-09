import { Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { randomUUID } from 'crypto';
import { Response } from 'express';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { avatarUrls, stableTtl } from '../../core/storage/avatar-urls';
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
import { ChatRealtimeService } from '../chat/chat-realtime.service';
import { groupName } from './group-name';
import { CreateGroupRequest, GroupMessageRequest } from './staff-chat.dto';

const GROUP_ROLES: UserRole[] = [...CHAT_STAFF_ROLES, UserRole.super_administrator];
const PAGE = 100;
const OLDER_PAGE = 20;
/** Signal channel of a group, apart from patient conversations. */
const channel = (groupId: string) => `group:${groupId}`;
const MAX_MEMBERS = 100;
const MAX_DEPUTIES = 3;
type GroupRole = 'owner' | 'deputy' | 'member';
const denied = () =>
  new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không có quyền thực hiện việc này.');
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
    private readonly realtime: ChatRealtimeService,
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
        group: { organizationId: { in: await this.clinicIds(principal) }, deletedAt: null },
      },
      include: { group: true },
    });
    if (!row) throw noGroup();
    return row;
  }

  /** Group calls follow exactly the rule for reading the group. */
  async requireMember(principal: AuthenticatedPrincipal, groupId: string) {
    return (await this.membership(principal, groupId)).group;
  }

  async overview(principal: AuthenticatedPrincipal) {
    const open = await this.clinics(principal);
    const clinicIds = open.map((o) => o.id);
    const mine = await this.prisma.staffGroupMember.findMany({
      where: {
        userId: principal.userId,
        group: { organizationId: { in: clinicIds }, deletedAt: null },
      },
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
            deletedAt: null,
            system: false,
          };
          const [unreadCount, mentions, newest] = await Promise.all([
            this.prisma.staffGroupMessage.count({ where: unread }),
            this.prisma.staffGroupMessage.count({
              where: { ...unread, mentionIds: { has: principal.userId } },
            }),
            // What a notification shows: the newest message nobody has read yet, and who sent it.
            this.prisma.staffGroupMessage.findFirst({
              where: unread,
              orderBy: { seq: 'desc' },
              select: { seq: true, senderId: true, body: true, fileName: true },
            }),
          ]);
          const sender = newest ? (await this.names([newest.senderId])).get(newest.senderId) : undefined;
          const peer = m.group.directKey ? await this.peer(principal, m.groupId) : null;
          return {
            id: m.groupId,
            name: peer ? peer.displayName : m.group.name,
            avatarUrl: peer ? peer.avatarUrl : await this.groupAvatar(m.group.avatarFileId),
            direct: m.group.directKey !== null,
            unreadCount,
            mentioned: mentions > 0,
            latest: newest
              ? {
                  seq: newest.seq,
                  senderName: sender ?? 'Thành viên',
                  preview: newest.body.trim().slice(0, 120) || (newest.fileName ? 'Đã gửi một tệp' : ''),
                }
              : null,
          };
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
    const name = groupName(dto.name);
    const group = await this.prisma.staffGroup.create({
      data: {
        organizationId: dto.organizationId,
        name,
        createdBy: principal.userId,
        members: {
          create: {
            userId: principal.userId,
            invitedBy: principal.userId,
            acceptedAt: new Date(),
            role: 'owner',
          },
        },
      },
    });
    await this.record(principal, group, 'chat.group.create');
    return { data: { id: group.id, name: group.name } };
  }

  async detail(principal: AuthenticatedPrincipal, groupId: string) {
    const { group, role } = await this.membership(principal, groupId);
    const members = await this.prisma.staffGroupMember.findMany({ where: { groupId } });
    const bans =
      role === 'member' ? [] : await this.prisma.staffGroupBan.findMany({ where: { groupId } });
    const people = await this.people([...members, ...bans].map((m) => m.userId));
    const direct = group.directKey !== null;
    const peerId = members.find((m) => m.userId !== principal.userId)?.userId ?? '';
    return {
      data: {
        id: group.id,
        name: direct ? (people.get(peerId)?.displayName ?? '') : group.name,
        avatarUrl: direct
          ? (people.get(peerId)?.avatarUrl ?? null)
          : await this.groupAvatar(group.avatarFileId),
        direct,
        myRole: role as GroupRole,
        maxMembers: MAX_MEMBERS,
        maxDeputies: MAX_DEPUTIES,
        banned: bans.map((b) => ({
          id: b.userId,
          displayName: people.get(b.userId)?.displayName ?? '',
        })),
        members: members.map((m) => ({
          id: m.userId,
          displayName: people.get(m.userId)?.displayName ?? '',
          avatarUrl: people.get(m.userId)?.avatarUrl ?? null,
          accepted: m.acceptedAt !== null,
          me: m.userId === principal.userId,
          role: m.role as GroupRole,
        })),
      },
    };
  }

  /** Colleagues who can still be invited, for the picker. */
  async candidates(principal: AuthenticatedPrincipal, groupId: string) {
    const { group } = await this.manager(principal, groupId);
    const where = { where: { groupId }, select: { userId: true } };
    const excluded = [
      ...(await this.prisma.staffGroupMember.findMany(where)),
      ...(await this.prisma.staffGroupBan.findMany(where)),
    ];
    const users = await this.prisma.user.findMany({
      where: {
        ...(await this.invitable(group.organizationId)),
        id: { notIn: excluded.map((m) => m.userId) },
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
    const { group } = await this.manager(principal, groupId);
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
      await this.locked(groupId, async (tx) => {
        if (await tx.staffGroupBan.count({ where: { groupId, userId: user.id } })) {
          throw new ConflictAppError('CONFLICT', 'Người này đang bị chặn khỏi nhóm.');
        }
        if ((await tx.staffGroupMember.count({ where: { groupId } })) >= MAX_MEMBERS) {
          throw new ConflictAppError('CONFLICT', `Nhóm đã đủ ${MAX_MEMBERS} thành viên.`);
        }
        await tx.staffGroupMember.create({
          data: { groupId, userId: user.id, invitedBy: principal.userId },
        });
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
    await this.locked(groupId, async (tx) => {
      // A group everyone had left goes to the next person who joins.
      const owned = await tx.staffGroupMember.count({ where: { groupId, role: 'owner' } });
      await tx.staffGroupMember.update({
        where: { groupId_userId: { groupId, userId: principal.userId } },
        // History before joining is not counted as unread.
        data: {
          acceptedAt: new Date(),
          lastReadSeq: group.lastSeq,
          ...(owned ? {} : { role: 'owner' }),
        },
      });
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
    if (!row || row.group.deletedAt) throw noGroup();
    if (row.group.directKey) throw denied();
    await this.locked(groupId, async (tx) => {
      const gone = await tx.staffGroupMember.delete({
        where: { groupId_userId: { groupId, userId: principal.userId } },
      });
      if (gone.role !== 'owner') return;
      // The gold key passes to a deputy, else to the longest-standing member.
      const joined = { groupId, acceptedAt: { not: null } };
      const oldest = { acceptedAt: 'asc' as const };
      const next =
        (await tx.staffGroupMember.findFirst({
          where: { ...joined, role: 'deputy' },
          orderBy: oldest,
        })) ?? (await tx.staffGroupMember.findFirst({ where: joined, orderBy: oldest }));
      if (!next) return;
      await tx.staffGroupMember.update({
        where: { groupId_userId: { groupId, userId: next.userId } },
        data: { role: 'owner' },
      });
    });
    await this.record(principal, row.group, 'chat.group.leave');
    return { data: { ok: true } };
  }

  /** The owner removes anyone; a deputy removes plain members. `ban` blocks a return. */
  async remove(principal: AuthenticatedPrincipal, groupId: string, userId: string, ban = false) {
    const me = await this.manager(principal, groupId);
    if (userId === principal.userId) throw denied();
    const key = { groupId_userId: { groupId, userId } };
    await this.locked(groupId, async (tx) => {
      const target = await tx.staffGroupMember.findUnique({ where: key });
      if (!target) throw new NotFoundAppError('Người này không ở trong nhóm.');
      const mine = await tx.staffGroupMember.findUnique({
        where: { groupId_userId: { groupId, userId: principal.userId } },
      });
      if (mine?.role !== 'owner' && !(mine?.role === 'deputy' && target.role === 'member')) {
        throw denied();
      }
      await tx.staffGroupMember.delete({ where: key });
      if (ban) {
        await tx.staffGroupBan.create({ data: { groupId, userId, bannedBy: principal.userId } });
      }
    });
    await this.record(principal, me.group, ban ? 'chat.group.ban' : 'chat.group.remove', {
      target: userId,
    });
    return { data: { ok: true } };
  }

  async unban(principal: AuthenticatedPrincipal, groupId: string, userId: string) {
    const { group } = await this.manager(principal, groupId);
    await this.prisma.staffGroupBan.deleteMany({ where: { groupId, userId } });
    await this.record(principal, group, 'chat.group.unban', { target: userId });
    return { data: { ok: true } };
  }

  /** Owner only. Giving `owner` away makes the caller a plain member. */
  async setRole(
    principal: AuthenticatedPrincipal,
    groupId: string,
    userId: string,
    role: GroupRole,
  ) {
    const { group } = await this.membership(principal, groupId);
    if (userId === principal.userId) throw denied();
    const key = (id: string) => ({ groupId_userId: { groupId, userId: id } });
    await this.locked(groupId, async (tx) => {
      const mine = await tx.staffGroupMember.findUnique({ where: key(principal.userId) });
      if (mine?.role !== 'owner') throw denied();
      const target = await tx.staffGroupMember.findUnique({ where: key(userId) });
      if (!target?.acceptedAt) {
        throw new NotFoundAppError('Người này chưa tham gia nhóm.');
      }
      if (
        role === 'deputy' &&
        target.role !== 'deputy' &&
        (await tx.staffGroupMember.count({ where: { groupId, role: 'deputy' } })) >= MAX_DEPUTIES
      ) {
        throw new ConflictAppError('CONFLICT', `Nhóm chỉ có tối đa ${MAX_DEPUTIES} phó nhóm.`);
      }
      await tx.staffGroupMember.update({ where: key(userId), data: { role } });
      if (role === 'owner') {
        await tx.staffGroupMember.update({
          where: key(principal.userId),
          data: { role: 'member' },
        });
      }
    });
    await this.record(principal, group, 'chat.group.role', { target: userId, role });
    return { data: { ok: true } };
  }

  /** Opens (once) the private conversation with someone listed in a group the caller is in. */
  async direct(principal: AuthenticatedPrincipal, groupId: string, userId: string) {
    const { group } = await this.membership(principal, groupId);
    const listed = await this.prisma.staffGroupMember.count({ where: { groupId, userId } });
    const active = await this.prisma.user.count({
      where: { ...(await this.invitable(group.organizationId)), id: userId },
    });
    if (userId === principal.userId || !listed || !active) {
      throw new NotFoundAppError('Không thể nhắn tin riêng cho người này.');
    }
    const [hospital] = await this.sameHospital([group.organizationId]);
    const directKey = [hospital.code.toLowerCase(), ...[principal.userId, userId].sort()].join(':');
    const find = () => this.prisma.staffGroup.findUnique({ where: { directKey } });
    let row = await find();
    if (!row) {
      const joined = { invitedBy: principal.userId, acceptedAt: new Date() };
      try {
        row = await this.prisma.staffGroup.create({
          data: {
            organizationId: group.organizationId,
            name: '',
            createdBy: principal.userId,
            directKey,
            members: {
              create: [
                { userId: principal.userId, ...joined },
                { userId, ...joined },
              ],
            },
          },
        });
        await this.record(principal, row, 'chat.direct.create', { target: userId });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) {
          throw error;
        }
        row = await find();
      }
    }
    return { data: { id: row!.id } };
  }

  /** Owner or deputy of the group. */
  private async manager(principal: AuthenticatedPrincipal, groupId: string) {
    const row = await this.membership(principal, groupId);
    if (row.role === 'member') throw denied();
    return row;
  }

  /**
   * Tells the group, in the conversation, something that happened in its call (started,
   * joined, left, ended). Written by the server about `actorId`; nobody edits it. A failure
   * here never affects the call.
   */
  async callNote(groupId: string, actorId: string, body: string): Promise<void> {
    try {
      await this.locked(groupId, async (tx) => {
        const group = await tx.staffGroup.findUnique({ where: { id: groupId } });
        if (!group || group.deletedAt) return;
        const { lastSeq } = await tx.staffGroup.update({
          where: { id: groupId },
          data: { lastSeq: { increment: 1 } },
        });
        await tx.staffGroupMessage.create({
          data: { groupId, seq: lastSeq, senderId: actorId, body, clientMessageId: randomUUID(), system: true },
        });
      });
      await this.realtime.publish(channel(groupId), { type: 'changed', only: 'messages' });
    } catch {
      // The call matters more than its entry in the conversation.
    }
  }

  /** Serialises membership changes of one group through its row lock. */
  private locked(groupId: string, work: (tx: Prisma.TransactionClient) => Promise<void>) {
    return this.prisma.$transaction(async (tx) => {
      await tx.staffGroup.update({ where: { id: groupId }, data: { lastSeq: { increment: 0 } } });
      await work(tx);
    });
  }

  private async peer(principal: AuthenticatedPrincipal, groupId: string) {
    const other = await this.prisma.staffGroupMember.findFirst({
      where: { groupId, userId: { not: principal.userId } },
    });
    const found = other ? (await this.people([other.userId])).get(other.userId) : undefined;
    return found ?? { displayName: '', avatarUrl: null };
  }

  private async groupAvatar(fileId: string | null): Promise<string | null> {
    if (!fileId) return null;
    const file = await this.prisma.uploadObject.findUnique({ where: { id: fileId } });
    return file ? this.storage.signApiDownload(file.id, file.storageKey, stableTtl()) : null;
  }

  /** Owner or deputy renames the group. A private conversation is named after the other person. */
  async rename(principal: AuthenticatedPrincipal, groupId: string, raw: string) {
    const { group } = await this.membership(principal, groupId);
    if (group.directKey) {
      const message = 'Không thể đổi tên cuộc trò chuyện riêng.';
      throw new ValidationAppError(
        [{ field: 'groupId', code: 'VALIDATION_ERROR', message }],
        message,
      );
    }
    const forbidden = () =>
      new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ trưởng nhóm hoặc phó nhóm được đổi tên nhóm.',
      );
    let name = '';
    let changed = false;
    // Role and group are read again under the row lock: a demotion, removal or deletion
    // happening at the same moment wins over the rename.
    await this.locked(groupId, async (tx) => {
      const current = await tx.staffGroup.findUniqueOrThrow({ where: { id: groupId } });
      const mine = await tx.staffGroupMember.findUnique({
        where: { groupId_userId: { groupId, userId: principal.userId } },
      });
      if (current.deletedAt || !mine?.acceptedAt) throw noGroup();
      if (mine.role !== 'owner' && mine.role !== 'deputy') throw forbidden();
      // Checked only now, so someone who may not rename learns nothing else.
      name = groupName(raw);
      if (name === current.name) return;
      const { lastSeq } = await tx.staffGroup.update({
        where: { id: groupId },
        data: { name, lastSeq: { increment: 1 } },
      });
      // Told in the conversation, after the sender's name: who changed it, to what, and when.
      await tx.staffGroupMessage.create({
        data: {
          groupId,
          seq: lastSeq,
          senderId: principal.userId,
          body: `đã đổi tên nhóm thành “${name}”`,
          clientMessageId: randomUUID(),
          system: true,
        },
      });
      await this.record(principal, current, 'chat.group.rename', undefined, tx);
      changed = true;
    });
    // After the commit, and without `only`, so open screens reload the group itself.
    if (changed) await this.realtime.publish(channel(groupId), { type: 'changed' });
    return { data: { id: groupId, name } };
  }

  /** Owner or deputy replaces the picture of a group. */
  async setAvatar(
    principal: AuthenticatedPrincipal,
    groupId: string,
    file: { buffer: Buffer } | undefined,
  ) {
    const { group } = await this.manager(principal, groupId);
    if (!file?.buffer?.length) {
      throw new ValidationAppError([
        { field: 'file', code: 'VALIDATION_ERROR', message: 'Cần chọn một ảnh.' },
      ]);
    }
    // Re-encoded and shrunk; camera and location data are dropped.
    const { thumbnail } = await processChatImage(file.buffer);
    const storageKey = `group-avatar/${randomUUID()}.webp`;
    await this.storage.putObject(storageKey, STORED_MIME, thumbnail);
    const created = await this.prisma.uploadObject.create({
      data: {
        ownerId: principal.userId,
        fileName: 'group-avatar.webp',
        contentType: STORED_MIME,
        context: 'group-avatar',
        storageKey,
        status: 'confirmed',
        confirmedAt: new Date(),
        expiresAt: new Date(),
      },
    });
    await this.prisma.staffGroup.update({
      where: { id: groupId },
      data: { avatarFileId: created.id },
    });
    if (group.avatarFileId) {
      const old = await this.prisma.uploadObject.findUnique({ where: { id: group.avatarFileId } });
      if (old) {
        await this.storage.deleteObject(old.storageKey);
        await this.prisma.uploadObject.delete({ where: { id: old.id } });
      }
    }
    await this.record(principal, group, 'chat.group.avatar');
    return { data: { avatarUrl: await this.groupAvatar(created.id) } };
  }

  /** Signals only; the messages are still read through messages(). */
  async stream(principal: AuthenticatedPrincipal, groupId: string, res: Response) {
    await this.membership(principal, groupId);
    await this.realtime.open(channel(groupId), principal.userId, 'staff', res);
  }

  async messages(
    principal: AuthenticatedPrincipal,
    groupId: string,
    afterSeq: number,
    beforeSeq?: number,
    delta = false,
  ) {
    await this.membership(principal, groupId);
    const older = beforeSeq !== undefined;
    const size = older ? OLDER_PAGE : PAGE;
    const rows = await this.prisma.staffGroupMessage.findMany({
      where: { groupId, deletedAt: null, seq: older ? { lt: beforeSeq } : { gt: afterSeq } },
      orderBy: { seq: older ? 'desc' : 'asc' },
      take: size + 1,
    });
    const page = rows.slice(0, size);
    if (older) page.reverse();
    // Every deleted id, so an open screen can drop messages it already has.
    const deleted = await this.prisma.staffGroupMessage.findMany({
      where: { groupId, deletedAt: { not: null } },
      select: { id: true },
    });
    return {
      data: {
        items: await this.present(principal, page),
        hasMore: rows.length > size,
        deletedIds: deleted.map((m) => m.id),
        ...(delta
          ? {}
          : {
              pinned: await this.present(
                principal,
                await this.prisma.staffGroupMessage.findMany({
                  where: { groupId, pinnedAt: { not: null }, deletedAt: null },
                  orderBy: { pinnedAt: 'desc' },
                  take: 20,
                }),
              ),
            }),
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
      !(await this.prisma.staffGroupMessage.count({
        where: { id: replyToId, groupId, deletedAt: null, system: false },
      }))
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
      row.deletedAt ||
      row.senderId !== principal.userId ||
      row.body !== body ||
      row.replyToId !== replyToId
    ) {
      throw new ConflictAppError('CONFLICT', 'Mã tin nhắn này đã được dùng. Vui lòng gửi lại.');
    }
    await this.realtime.publish(channel(groupId), { type: 'changed', only: 'messages' });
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
    if (!row || row.deletedAt || row.senderId !== principal.userId || !row.fileKey) {
      throw new ConflictAppError('CONFLICT', 'Mã tin nhắn này đã được dùng. Vui lòng gửi lại.');
    }
    await this.realtime.publish(channel(groupId), { type: 'changed', only: 'messages' });
    const [message] = await this.present(principal, [row]);
    return { data: message };
  }

  async readFile(principal: AuthenticatedPrincipal, groupId: string, messageId: string) {
    const { group } = await this.membership(principal, groupId);
    const row = await this.prisma.staffGroupMessage.findFirst({
      where: { id: messageId, groupId, fileKey: { not: null }, deletedAt: null },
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
      where: { id: messageId, groupId, deletedAt: null, system: false },
      data: { pinnedAt: pinned ? new Date() : null },
    });
    if (!count) throw new NotFoundAppError('Không tìm thấy tin nhắn.');
    await this.realtime.publish(channel(groupId), { type: 'changed' });
    return { data: { messageId, pinned } };
  }

  /** Only the sender; it disappears for every member and the row is kept. */
  async removeMessage(principal: AuthenticatedPrincipal, groupId: string, messageId: string) {
    const { group } = await this.membership(principal, groupId);
    const row = await this.prisma.staffGroupMessage.findFirst({
      where: { id: messageId, groupId },
      select: { system: true, senderId: true, deletedAt: true },
    });
    if (!row) throw new NotFoundAppError('Không tìm thấy tin nhắn.');
    if (row.senderId !== principal.userId) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn chỉ xoá được tin nhắn của chính mình.');
    }
    if (row.system) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Không xoá được thông báo của hệ thống.');
    }
    if (!row.deletedAt) {
      await this.prisma.staffGroupMessage.update({
        where: { id: messageId },
        data: { deletedAt: new Date(), pinnedAt: null },
      });
      await this.record(principal, group, 'chat.group.message.delete', { messageId });
      await this.realtime.publish(channel(groupId), { type: 'changed' });
    }
    return { data: { ok: true } };
  }

  /** Owner only. A private conversation has no owner and cannot be deleted. */
  async removeGroup(principal: AuthenticatedPrincipal, groupId: string) {
    const { group, role } = await this.membership(principal, groupId);
    if (group.directKey || role !== 'owner') {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Chỉ trưởng nhóm xoá được nhóm.');
    }
    await this.prisma.staffGroup.update({ where: { id: groupId }, data: { deletedAt: new Date() } });
    await this.record(principal, group, 'chat.group.delete');
    await this.realtime.publish(channel(groupId), { type: 'changed' });
    return { data: { ok: true } };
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
    const avatars = await avatarUrls(this.prisma, this.storage, users);
    return new Map(
      users.map((u) => [
        u.id,
        { displayName: u.displayName, avatarUrl: avatars.get(u.id) ?? null },
      ]),
    );
  }

  private async present(
    principal: AuthenticatedPrincipal,
    rows: Prisma.StaffGroupMessageGetPayload<object>[],
  ) {
    const quoted = await this.prisma.staffGroupMessage.findMany({
      where: {
        id: { in: rows.flatMap((r) => (r.replyToId ? [r.replyToId] : [])) },
        deletedAt: null,
      },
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
      system: r.system,
      senderId: r.senderId,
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
    tx?: Prisma.TransactionClient,
  ) {
    const entry: Parameters<AuditService['write']>[0] = {
      actorId: principal.userId,
      action,
      resourceType: 'staff_group',
      resourceId: group.id,
      organizationId: group.organizationId,
      result: 'success',
      sourceModule: 'chat',
      ...(detail ? { afterRedacted: detail } : {}),
    };
    return this.audit.write(entry, tx);
  }
}
