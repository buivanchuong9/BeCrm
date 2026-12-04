import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ChatAttachment, ChatConversation } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import { ChatAccessService } from './chat-access.service';
import { detectDocument, documentName } from './chat-document';
import { clearedSeq, expiredError, isExpired } from './chat-rules';
import { processChatImage, STORED_MIME } from './chat-image';
import { ChatRequestContext } from './chat.types';

const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PENDING_PER_UPLOADER = 10;
const PURGE_BATCH = 200;
const NOT_FOUND = 'Không tìm thấy ảnh.';

/** Chat images live in the application's object storage under server-made names and are
 * only ever returned through `read`, which checks conversation access each time. */
@Injectable()
export class ChatAttachmentsService {
  private readonly logger = new Logger(ChatAttachmentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ChatAccessService,
    private readonly storage: ObjectStorageService,
    private readonly audit: AuditService,
  ) {}

  async upload(
    principal: AuthenticatedPrincipal,
    conversationId: string,
    file: { buffer: Buffer; originalname?: string } | undefined,
    context: ChatRequestContext,
  ) {
    const conversation = await this.access.loadVisible(principal, conversationId);
    // Same rules as sending text.
    if (conversation.appointmentId) {
      const appointment = await this.prisma.appointment.findUnique({
        where: { id: conversation.appointmentId },
        select: { startAt: true },
      });
      if (isExpired(appointment)) throw expiredError();
    }
    if (principal.portal === 'admin' && conversation.assignedStaffId !== principal.userId) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ người đang phụ trách hội thoại được trả lời.',
      );
    }
    if (principal.portal === 'admin' && conversation.status === 'closed') {
      throw new ConflictAppError(
        'CHAT_CONVERSATION_CLOSED',
        'Hội thoại đã đóng. Vui lòng mở lại trước khi gửi tin.',
      );
    }
    if (!file?.buffer?.length) {
      throw new ValidationAppError([
        { field: 'file', code: 'VALIDATION_ERROR', message: 'Cần chọn một tệp.' },
      ]);
    }
    const pending = await this.prisma.chatAttachment.count({
      where: {
        conversationId,
        uploaderId: principal.userId,
        messageId: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (pending >= MAX_PENDING_PER_UPLOADER) {
      throw new ConflictAppError(
        'CHAT_TOO_MANY_PENDING_IMAGES',
        'Bạn có quá nhiều ảnh đã tải lên nhưng chưa gửi.',
      );
    }

    const doc = detectDocument(file.buffer);
    const image = doc ? null : await processChatImage(file.buffer);
    const data = image ? image.data : file.buffer;
    const name = randomUUID();
    // The row comes first, so a file written to storage is never left untracked.
    const row = await this.prisma.chatAttachment.create({
      data: {
        conversationId,
        uploaderId: principal.userId,
        kind: doc ? 'document' : 'image',
        originalMime: doc ? doc.mime : image!.originalMime,
        fileName: doc ? documentName(file.originalname, doc.ext) : null,
        size: data.length,
        width: image?.width ?? 0,
        height: image?.height ?? 0,
        storageKey: `chat/${name}.${doc ? doc.ext : 'webp'}`,
        // The column is required and unique; a document writes nothing there.
        thumbKey: `chat/${name}.thumb.webp`,
        sha256: createHash('sha256').update(data).digest('hex'),
        status: 'processing',
        expiresAt: new Date(Date.now() + PENDING_TTL_MS),
      },
    });
    try {
      await this.storage.putObject(row.storageKey, doc ? doc.mime : STORED_MIME, data);
      if (image) await this.storage.putObject(row.thumbKey, STORED_MIME, image.thumbnail);
      await this.prisma.$transaction(async (tx) => {
        await tx.chatAttachment.update({ where: { id: row.id }, data: { status: 'ready' } });
        await this.audit.write(
          this.entry(principal.userId, 'chat.attachment.upload', row, conversation, context),
          tx,
        );
      });
    } catch (error) {
      await this.remove(row).catch(() => undefined); // the hourly purge retries
      throw error;
    }
    return { data: this.describe(row) };
  }

  async read(
    principal: AuthenticatedPrincipal,
    attachmentId: string,
    thumbnail: boolean,
    context: ChatRequestContext,
  ): Promise<{ bytes: Buffer; mime: string; fileName: string | null }> {
    const { attachment, conversation } = await this.load(principal, attachmentId);
    // A file goes with its message: deleted, or deleted with this side's history.
    if (attachment.messageId) {
      const visible = await this.prisma.chatMessage.count({
        where: {
          id: attachment.messageId,
          deletedAt: null,
          seq: { gt: clearedSeq(conversation, principal.portal) },
        },
      });
      if (!visible) throw new NotFoundAppError(NOT_FOUND);
    }
    const bytes = await this.storage.readObjectBytes(
      thumbnail && attachment.kind === 'image' ? attachment.thumbKey : attachment.storageKey,
    );
    // Written before the bytes leave: an unrecorded view does not happen.
    await this.audit.write(
      this.entry(principal.userId, 'chat.attachment.view', attachment, conversation, context),
    );
    const isImage = attachment.kind === 'image';
    return {
      bytes: Buffer.from(bytes),
      mime: isImage ? STORED_MIME : attachment.originalMime,
      fileName: isImage ? null : attachment.fileName,
    };
  }

  private describe(row: ChatAttachment) {
    return {
      id: row.id,
      width: row.width,
      height: row.height,
      kind: row.kind,
      name: row.fileName,
      size: row.size,
    };
  }

  /** Withdraws an image the caller uploaded and has not sent yet. */
  async discard(
    principal: AuthenticatedPrincipal,
    attachmentId: string,
    context: ChatRequestContext,
  ) {
    const { attachment, conversation } = await this.load(principal, attachmentId);
    if (attachment.uploaderId !== principal.userId || attachment.messageId !== null) {
      throw new ConflictAppError(
        'CHAT_ATTACHMENT_UNAVAILABLE',
        'Chỉ xóa được ảnh do chính bạn tải lên và chưa gửi.',
      );
    }
    // Expire it first: it stops being served and sendable even if deletion fails.
    const { count } = await this.prisma.chatAttachment.updateMany({
      where: { id: attachment.id, messageId: null },
      data: { expiresAt: new Date() },
    });
    if (count !== 1) throw new NotFoundAppError(NOT_FOUND);
    await this.remove(attachment);
    await this.audit.write(
      this.entry(principal.userId, 'chat.attachment.delete', attachment, conversation, context),
    );
    return { data: { id: attachment.id } };
  }

  @Cron(CronExpression.EVERY_HOUR)
  async purgeExpired(now: Date = new Date()): Promise<number> {
    const expired = await this.prisma.chatAttachment.findMany({
      where: { expiresAt: { lte: now } },
      include: { conversation: true },
      orderBy: { expiresAt: 'asc' },
      take: PURGE_BATCH,
    });
    let removed = 0;
    for (const attachment of expired) {
      try {
        await this.remove(attachment);
        await this.audit.write(
          this.entry(
            null,
            'chat.attachment.delete',
            attachment,
            attachment.conversation,
            {},
            'retention',
          ),
        );
        removed += 1;
      } catch (error) {
        // The row stays, so the next run tries again.
        this.logger.error(
          `Could not purge chat attachment ${attachment.id}: ${(error as Error).name}`,
        );
      }
    }
    return removed;
  }

  /** Files first, then the row. */
  private async remove(attachment: ChatAttachment): Promise<void> {
    await this.storage.deleteObject(attachment.storageKey);
    await this.storage.deleteObject(attachment.thumbKey);
    await this.prisma.chatAttachment.deleteMany({ where: { id: attachment.id } });
  }

  private async load(principal: AuthenticatedPrincipal, attachmentId: string) {
    // Checked before the lookup, so a platform admin learns nothing about ids.
    this.access.assertNotPlatformAdmin(principal);
    const attachment = await this.prisma.chatAttachment.findFirst({
      where: {
        id: attachmentId,
        status: 'ready',
        expiresAt: { gt: new Date() },
        conversation: { is: this.access.scope(principal) },
        // An unsent image is still private to whoever is composing.
        OR: [{ messageId: { not: null } }, { uploaderId: principal.userId }],
      },
      include: { conversation: true },
    });
    if (!attachment) throw new NotFoundAppError(NOT_FOUND);
    return { attachment, conversation: attachment.conversation };
  }

  private entry(
    actorId: string | null,
    action: string,
    attachment: ChatAttachment,
    conversation: ChatConversation,
    context: ChatRequestContext,
    reason?: string,
  ) {
    return {
      actorId,
      action,
      resourceType: 'chat_attachment',
      resourceId: attachment.id,
      patientId: conversation.patientId,
      organizationId: conversation.organizationId,
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      result: 'success' as const,
      reason: reason ?? null,
      sourceModule: 'chat',
    };
  }
}
