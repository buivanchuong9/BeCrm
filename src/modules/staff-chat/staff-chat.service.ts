import { Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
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
  ) {}

  /** Clinics where the caller currently holds a chat staff role. */
  private clinicIds(principal: AuthenticatedPrincipal): string[] {
    this.access.assertPortal(principal, 'admin');
    const ids = principal.memberships
      .filter((m) => GROUP_ROLES.includes(m.role))
      .map((m) => m.organizationId);
    if (ids.length === 0) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Vai trò của bạn không được dùng chat nội bộ.');
    }
    return [...new Set(ids)];
  }

  /** A group the caller may not see looks like one that does not exist. */
  private async membership(principal: AuthenticatedPrincipal, groupId: string, accepted = true) {
    const row = await this.prisma.staffGroupMember.findFirst({
      where: {
        groupId,
        userId: principal.userId,
        acceptedAt: accepted ? { not: null } : null,
        group: { organizationId: { in: this.clinicIds(principal) } },
      },
      include: { group: true },
    });
    if (!row) throw noGroup();
    return row;
  }

  async overview(principal: AuthenticatedPrincipal) {
    const clinicIds = this.clinicIds(principal);
    const mine = await this.prisma.staffGroupMember.findMany({
      where: { userId: principal.userId, group: { organizationId: { in: clinicIds } } },
      include: { group: true },
      orderBy: { group: { createdAt: 'desc' } },
    });
    const inviters = await this.names(mine.filter((m) => !m.acceptedAt).map((m) => m.invitedBy));
    const clinics = await this.prisma.organization.findMany({
      where: { id: { in: clinicIds } },
      select: { id: true, name: true, code: true },
    });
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
    if (!this.clinicIds(principal).includes(dto.organizationId)) {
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
    const names = await this.names(members.map((m) => m.userId));
    return {
      data: {
        id: group.id,
        name: group.name,
        members: members.map((m) => ({
          id: m.userId,
          displayName: names.get(m.userId) ?? '',
          accepted: m.acceptedAt !== null,
          me: m.userId === principal.userId,
        })),
      },
    };
  }

  async invite(principal: AuthenticatedPrincipal, groupId: string, email: string) {
    const { group } = await this.membership(principal, groupId);
    const now = new Date();
    const user = await this.prisma.user.findFirst({
      where: {
        email: email.trim().toLowerCase(),
        status: 'active',
        memberships: {
          some: {
            organizationId: group.organizationId,
            role: { in: GROUP_ROLES },
            status: 'active',
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          },
        },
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
    this.clinicIds(principal);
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
    if (!row || row.senderId !== principal.userId || row.body !== body) {
      throw new ConflictAppError('CONFLICT', 'Mã tin nhắn này đã được dùng. Vui lòng gửi lại.');
    }
    const [message] = await this.present(principal, [row]);
    return { data: message };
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

  private async present(
    principal: AuthenticatedPrincipal,
    rows: Prisma.StaffGroupMessageGetPayload<object>[],
  ) {
    const names = await this.names(rows.flatMap((r) => [r.senderId, ...r.mentionIds]));
    return rows.map((r) => ({
      id: r.id,
      seq: r.seq,
      mine: r.senderId === principal.userId,
      senderName: names.get(r.senderId) ?? '',
      body: r.body,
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
