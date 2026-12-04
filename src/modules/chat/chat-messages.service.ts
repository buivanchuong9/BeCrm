import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatConversation, Prisma } from '@prisma/client';
import { createHash } from 'crypto';
import { Response } from 'express';
import { AppConfiguration } from '../../core/configuration/configuration';
import { PrismaService } from '../../core/database/prisma.service';
import { withWriteConflictRetry } from '../../core/database/write-conflict-retry';
import {
  AppError,
  ConflictAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { IdempotencyService } from '../../core/idempotency/idempotency.service';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ChatAccessService } from './chat-access.service';
import { ChatRealtimeService } from './chat-realtime.service';
import { ListMessagesQuery, SendMessageRequest } from './dto/chat.dto';

const MESSAGE_INCLUDE = {
  attachments: {
    where: { status: 'ready' },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
  replyTo: true,
} satisfies Prisma.ChatMessageInclude;

type MessageRow = Prisma.ChatMessageGetPayload<{ include: typeof MESSAGE_INCLUDE }>;

const SEND_ROUTE = 'POST chat message';
const DAY_MS = 24 * 60 * 60 * 1000;

const keyReused = () =>
  new AppError(
    'IDEMPOTENCY_PAYLOAD_MISMATCH',
    'Mã tin nhắn này đã được dùng cho nội dung khác. Vui lòng tạo mã mới.',
    HttpStatus.UNPROCESSABLE_ENTITY,
  );

const closedError = () =>
  new ConflictAppError(
    'CHAT_CONVERSATION_CLOSED',
    'Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin.',
  );

/** Plain text: line breaks and tabs stay, other control characters go. */
export function normalizeBody(body: string | undefined): string {
  return (body ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, '')
    .trim();
}

@Injectable()
export class ChatMessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly idempotency: IdempotencyService,
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly realtime: ChatRealtimeService,
  ) {}

  async list(principal: AuthenticatedPrincipal, conversationId: string, query: ListMessagesQuery) {
    const conversation = await this.access.loadVisible(principal, conversationId);
    const { beforeSeq } = query;
    const older = beforeSeq !== undefined;
    const rows = await this.prisma.chatMessage.findMany({
      where: { conversationId, seq: older ? { lt: beforeSeq } : { gt: query.afterSeq } },
      include: MESSAGE_INCLUDE,
      orderBy: { seq: older ? 'desc' : 'asc' },
      take: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    // Items are always returned oldest first.
    if (older) page.reverse();
    const reactionsFrom = query.reactionsFromSeq ?? (older ? (page[0]?.seq ?? 0) : 0);
    return {
      data: {
        items: await this.present(principal, page),
        // Left out of a delta read; the client keeps what it has.
        ...(query.delta
          ? {}
          : {
              // Not just this page: a reaction can land on a message the client already holds.
              reactions: await this.reactions(principal, conversationId, reactionsFrom),
              pinned: await this.pinned(conversationId),
              ...(await this.peerState(principal, conversation)),
            }),
        hasMore: rows.length > query.limit,
        status: conversation.status,
        lastSeq: conversation.lastSeq,
        assignedStaffId: conversation.assignedStaffId,
      },
    };
  }

  async send(principal: AuthenticatedPrincipal, conversationId: string, dto: SendMessageRequest) {
    // Access first: nothing about the conversation is revealed or written before it.
    const conversation = await this.access.loadVisible(principal, conversationId);
    const body = normalizeBody(dto.body);
    const attachmentIds = dto.attachmentIds ?? [];
    if (!body && attachmentIds.length === 0) {
      throw new ValidationAppError([
        { field: 'body', code: 'VALIDATION_ERROR', message: 'Tin nhắn cần có nội dung hoặc ảnh.' },
      ]);
    }
    this.assertMaySend(principal, conversation);
    const senderRole = this.access.senderRole(principal, conversation.organizationId);
    const contentHash = createHash('sha256')
      .update(
        JSON.stringify([
          body,
          [...attachmentIds].sort(),
          // Left out when absent, so hashes of earlier messages still match.
          ...(dto.replyToId ? [dto.replyToId] : []),
        ]),
      )
      .digest('hex');

    // Only the message id is stored with the key, never the text.
    const outcome = await this.idempotency.begin({
      principalId: principal.userId,
      principalScope: 'user',
      route: SEND_ROUTE,
      target: conversationId,
      idempotencyKey: dto.clientMessageId,
      requestBody: undefined,
      fingerprint: contentHash,
      mismatch: keyReused,
    });
    if (outcome.kind === 'replay') {
      const { messageId } = outcome.body as { messageId: string };
      return this.one(principal, messageId);
    }

    try {
      const messageId = await withWriteConflictRetry(
        () =>
          this.prisma.$transaction((tx) =>
            this.append(tx, principal, conversation, {
              body,
              attachmentIds,
              contentHash,
              senderRole,
              replyToId: dto.replyToId,
              clientMessageId: dto.clientMessageId,
            }),
          ),
        () => new ConflictAppError('CONCURRENCY_CONFLICT', 'Hệ thống đang bận. Vui lòng gửi lại.'),
      );
      await this.idempotency.complete(outcome.recordId, HttpStatus.CREATED, { messageId });
      await this.realtime.publish(conversationId, { type: 'changed', only: 'messages' });
      return this.one(principal, messageId);
    } catch (error) {
      await this.idempotency.fail(outcome.recordId);
      throw error;
    }
  }

  private assertMaySend(principal: AuthenticatedPrincipal, conversation: ChatConversation): void {
    if (principal.portal === 'user') return;
    // Any staff member who may see the conversation may answer it; nobody has to claim first.
    if (conversation.status === 'closed') throw closedError();
  }

  private async append(
    tx: Prisma.TransactionClient,
    principal: AuthenticatedPrincipal,
    conversation: ChatConversation,
    input: {
      body: string;
      attachmentIds: string[];
      contentHash: string;
      senderRole: Prisma.ChatMessageCreateInput['senderRole'];
      clientMessageId: string;
      replyToId?: string;
    },
  ): Promise<string> {
    const isPatient = principal.portal === 'user';
    const now = new Date();
    // Taking the conversation row lock first serialises concurrent senders, so the
    // sequence has no duplicates and no gaps (a rollback gives the number back).
    const { count } = await tx.chatConversation.updateMany({
      where: {
        id: conversation.id,
        // A close that happened meanwhile stops a staff reply.
        ...(isPatient ? {} : { status: { not: 'closed' } }),
      },
      data: { lastSeq: { increment: 1 } },
    });
    if (count !== 1) throw closedError();

    // The idempotency record expires; the unique client id on the message does not.
    const existing = await tx.chatMessage.findUnique({
      where: {
        conversationId_clientMessageId: {
          conversationId: conversation.id,
          clientMessageId: input.clientMessageId,
        },
      },
    });
    if (existing) {
      if (existing.senderId !== principal.userId || existing.contentHash !== input.contentHash) {
        throw keyReused();
      }
      await tx.chatConversation.update({
        where: { id: conversation.id },
        data: { lastSeq: { decrement: 1 } },
      });
      return existing.id;
    }

    const { lastSeq: seq } = await tx.chatConversation.update({
      where: { id: conversation.id },
      data: { status: isPatient ? 'waiting_staff' : 'waiting_patient', lastMessageAt: now },
      select: { lastSeq: true },
    });
    // The first staff member to answer takes responsibility; an existing assignee keeps it.
    if (!isPatient) {
      await tx.chatConversation.updateMany({
        where: { id: conversation.id, assignedStaffId: null },
        data: { assignedStaffId: principal.userId },
      });
    }
    if (input.replyToId) {
      // Never quote a message from another conversation.
      const quoted = await tx.chatMessage.count({
        where: { id: input.replyToId, conversationId: conversation.id },
      });
      if (!quoted) throw new NotFoundAppError('Không tìm thấy tin nhắn được trả lời.');
    }
    const message = await tx.chatMessage.create({
      data: {
        conversationId: conversation.id,
        senderId: principal.userId,
        senderRole: input.senderRole,
        seq,
        body: input.body,
        clientMessageId: input.clientMessageId,
        contentHash: input.contentHash,
        replyToId: input.replyToId,
        attachmentCount: input.attachmentIds.length,
        createdAt: now,
      },
    });
    if (input.attachmentIds.length > 0) {
      const days = this.config.get('chat', { infer: true }).imageRetentionDays;
      const linked = await tx.chatAttachment.updateMany({
        where: {
          id: { in: input.attachmentIds },
          conversationId: conversation.id,
          uploaderId: principal.userId,
          messageId: null,
          status: 'ready',
          expiresAt: { gt: now },
        },
        // Unsent images live for a day; sent ones for the retention period.
        data: { messageId: message.id, expiresAt: new Date(now.getTime() + days * DAY_MS) },
      });
      if (linked.count !== input.attachmentIds.length) {
        throw new ConflictAppError(
          'CHAT_ATTACHMENT_UNAVAILABLE',
          'Ảnh đính kèm không còn dùng được. Vui lòng chọn và tải lên lại.',
        );
      }
    }
    // The sender's own message is read; anything older they had not opened stays unread.
    await tx.$executeRaw`
      INSERT INTO conversation_participants (conversation_id, user_id, last_read_seq)
      VALUES (${conversation.id}::uuid, ${principal.userId}::uuid, ${seq === 1 ? 1 : 0})
      ON CONFLICT (conversation_id, user_id) DO UPDATE SET last_read_seq =
        CASE WHEN conversation_participants.last_read_seq = ${seq - 1} THEN ${seq}
             ELSE conversation_participants.last_read_seq END`;
    return message.id;
  }

  async markRead(principal: AuthenticatedPrincipal, conversationId: string, lastReadSeq: number) {
    const conversation = await this.access.loadVisible(principal, conversationId);
    const value = Math.min(lastReadSeq, conversation.lastSeq);
    const before = await this.prisma.chatParticipant.findFirst({
      where: { conversationId, userId: principal.userId },
      select: { lastReadSeq: true },
    });
    const rows = await this.prisma.$queryRaw<Array<{ last_read_seq: number }>>`
      INSERT INTO conversation_participants (conversation_id, user_id, last_read_seq)
      VALUES (${conversationId}::uuid, ${principal.userId}::uuid, ${value})
      ON CONFLICT (conversation_id, user_id) DO UPDATE
        SET last_read_seq = GREATEST(conversation_participants.last_read_seq, ${value})
      RETURNING last_read_seq`;
    // Only a real advance is announced, or two open screens would signal each other for ever.
    if (rows[0].last_read_seq > (before?.lastReadSeq ?? 0)) {
      await this.realtime.publish(conversationId, { type: 'changed' });
    }
    return { data: { lastReadSeq: rows[0].last_read_seq } };
  }

  /** One reaction per person per message; null takes it back. */
  async react(
    principal: AuthenticatedPrincipal,
    conversationId: string,
    messageId: string,
    emoji: string | null,
  ) {
    await this.access.loadVisible(principal, conversationId);
    const message = await this.prisma.chatMessage.findFirst({
      where: { id: messageId, conversationId, deletedAt: null },
      select: { id: true },
    });
    if (!message) throw new NotFoundAppError('Không tìm thấy tin nhắn.');
    const key = { messageId, userId: principal.userId };
    if (emoji) {
      await this.prisma.chatMessageReaction.upsert({
        where: { messageId_userId: key },
        create: { ...key, emoji },
        update: { emoji },
      });
    } else {
      await this.prisma.chatMessageReaction.deleteMany({ where: key });
    }
    await this.realtime.publish(conversationId, { type: 'changed' });
    return { data: { messageId, emoji } };
  }

  /** Either side may pin; everyone in the conversation sees the same pins. */
  async pin(
    principal: AuthenticatedPrincipal,
    conversationId: string,
    messageId: string,
    pinned: boolean,
  ) {
    await this.access.loadVisible(principal, conversationId);
    const { count } = await this.prisma.chatMessage.updateMany({
      where: { id: messageId, conversationId, deletedAt: null },
      data: { pinnedAt: pinned ? new Date() : null },
    });
    if (!count) throw new NotFoundAppError('Không tìm thấy tin nhắn.');
    await this.realtime.publish(conversationId, { type: 'changed' });
    return { data: { messageId, pinned } };
  }

  /** Unread messages across every conversation the caller may see (menu badge). */
  async unreadTotal(principal: AuthenticatedPrincipal) {
    const rows = await this.prisma.chatConversation.findMany({
      where: {
        AND: [
          this.access.scope(principal),
          { messages: { some: { senderId: { not: principal.userId }, deletedAt: null } } },
        ],
      },
      select: { id: true },
    });
    if (rows.length === 0) return { data: { count: 0 } };
    const [{ unread }] = await this.prisma.$queryRaw<Array<{ unread: number }>>`
      SELECT COUNT(*)::int AS unread
      FROM messages m
      LEFT JOIN conversation_participants p
        ON p.conversation_id = m.conversation_id AND p.user_id = ${principal.userId}::uuid
      WHERE m.conversation_id IN (${Prisma.join(rows.map((r) => Prisma.sql`${r.id}::uuid`))})
        AND m.sender_id <> ${principal.userId}::uuid
        AND m.deleted_at IS NULL
        AND m.seq > COALESCE(p.last_read_seq, 0)`;
    return { data: { count: unread } };
  }

  private async pinned(conversationId: string) {
    const rows = await this.prisma.chatMessage.findMany({
      where: { conversationId, pinnedAt: { not: null }, deletedAt: null },
      orderBy: { pinnedAt: 'desc' },
      take: 20,
    });
    const staff = await this.prisma.user.findMany({
      where: { id: { in: rows.filter((r) => r.senderRole !== 'patient').map((r) => r.senderId) } },
      select: { id: true, displayName: true },
    });
    return rows.map((r) => ({
      id: r.id,
      seq: r.seq,
      senderRole: r.senderRole,
      senderName: staff.find((u) => u.id === r.senderId)?.displayName ?? null,
      excerpt: r.body.slice(0, 140),
      attachmentCount: r.attachmentCount,
    }));
  }

  private async reactions(
    principal: AuthenticatedPrincipal,
    conversationId: string,
    fromSeq: number,
  ) {
    const rows = await this.prisma.chatMessageReaction.findMany({
      where: { message: { conversationId, seq: { gte: fromSeq }, deletedAt: null } },
      orderBy: { createdAt: 'asc' },
    });
    const grouped = new Map<
      string,
      { messageId: string; emoji: string; count: number; mine: boolean }
    >();
    for (const row of rows) {
      const id = `${row.messageId}:${row.emoji}`;
      const item = grouped.get(id) ?? {
        messageId: row.messageId,
        emoji: row.emoji,
        count: 0,
        mine: false,
      };
      item.count += 1;
      item.mine ||= row.userId === principal.userId;
      grouped.set(id, item);
    }
    return [...grouped.values()];
  }

  async typing(principal: AuthenticatedPrincipal, conversationId: string) {
    const conversation = await this.access.loadVisible(principal, conversationId);
    // Someone who cannot send is not "typing a reply".
    this.assertMaySend(principal, conversation);
    await this.realtime.publish(conversationId, {
      type: 'typing',
      side: principal.portal === 'user' ? 'patient' : 'staff',
    });
    return { data: { ok: true } };
  }

  /** Opens the signal stream after the same access check as reading messages. */
  async stream(principal: AuthenticatedPrincipal, conversationId: string, res: Response) {
    await this.access.loadVisible(principal, conversationId);
    const side = principal.portal === 'user' ? 'patient' : 'staff';
    await this.realtime.open(conversationId, principal.userId, side, res);
  }

  /** How far the other side has read, and whether it has the conversation open. */
  private async peerState(principal: AuthenticatedPrincipal, conversation: ChatConversation) {
    const patient = await this.prisma.patient.findUniqueOrThrow({
      where: { id: conversation.patientId },
      select: { userId: true },
    });
    const iAmPatient = principal.portal === 'user';
    const { _max } = await this.prisma.chatParticipant.aggregate({
      where: {
        conversationId: conversation.id,
        userId: iAmPatient ? { not: principal.userId } : (patient.userId ?? principal.userId),
      },
      _max: { lastReadSeq: true },
    });
    return {
      peerReadSeq: _max.lastReadSeq ?? 0,
      peerOnline: await this.realtime.isOnline(conversation.id, iAmPatient ? 'staff' : 'patient'),
    };
  }

  private async one(principal: AuthenticatedPrincipal, messageId: string) {
    const row = await this.prisma.chatMessage.findUniqueOrThrow({
      where: { id: messageId },
      include: MESSAGE_INCLUDE,
    });
    const [message] = await this.present(principal, [row]);
    return { data: message };
  }

  private async present(principal: AuthenticatedPrincipal, rows: MessageRow[]) {
    const quoted = rows.flatMap((row) => (row.replyTo ? [row.replyTo] : []));
    const staffIds = [
      ...new Set(
        [...rows, ...quoted]
          .filter((row) => row.senderRole !== 'patient')
          .map((row) => row.senderId),
      ),
    ];
    const staff = staffIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: staffIds } },
          select: { id: true, displayName: true },
        })
      : [];
    const names = new Map(staff.map((user) => [user.id, user.displayName]));
    const now = Date.now();
    return rows.map((row) => ({
      id: row.id,
      seq: row.seq,
      senderRole: row.senderRole,
      senderName: names.get(row.senderId) ?? null,
      mine: row.senderId === principal.userId,
      clientMessageId: row.senderId === principal.userId ? row.clientMessageId : null,
      body: row.deletedAt ? '' : row.body,
      createdAt: row.createdAt.toISOString(),
      deleted: row.deletedAt !== null,
      replyTo: row.replyTo
        ? {
            seq: row.replyTo.seq,
            senderRole: row.replyTo.senderRole,
            senderName: names.get(row.replyTo.senderId) ?? null,
            excerpt: row.replyTo.deletedAt ? '' : row.replyTo.body.slice(0, 140),
            attachmentCount: row.replyTo.attachmentCount,
          }
        : null,
      attachmentCount: row.attachmentCount,
      attachments: row.deletedAt
        ? []
        : row.attachments
            .filter((file) => file.expiresAt.getTime() > now)
            .map((file) => ({
              id: file.id,
              width: file.width,
              height: file.height,
              kind: file.kind,
              name: file.fileName,
              size: file.size,
            })),
    }));
  }
}
