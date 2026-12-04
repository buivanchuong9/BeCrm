import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AccountThrottlerGuard } from '../../core/security/account-throttler.guard';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ClinicalWrite } from '../../core/security/clinical-write.decorator';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { ChatAttachmentsService } from './chat-attachments.service';
import { ChatConversationsService } from './chat-conversations.service';
import { attachmentHeader } from './chat-document';
import { MAX_CHAT_IMAGE_BYTES } from './chat-image';
import { ChatMessagesService } from './chat-messages.service';
import { CHAT_SEND_LIMIT, CHAT_SYNC_LIMIT } from './chat-rate';
import { ChatRequestContext } from './chat.types';
import {
  ListInboxQuery,
  ListMessagesQuery,
  MarkReadRequest,
  PinRequest,
  ReactRequest,
  SendMessageRequest,
  StartConversationRequest,
  TransferConversationRequest,
} from './dto/chat.dto';

const contextOf = (req: Request): ChatRequestContext => ({
  requestId: req.requestId,
  ip: req.ip,
  userAgent: req.header('user-agent'),
});

@ApiTags('chat')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('user')
@Controller({ path: 'chat/my', version: '1' })
export class PatientChatController {
  constructor(private readonly conversations: ChatConversationsService) {}

  @Get('hidden-appointments')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: '[v2.9.9 NEW] Lịch hẹn mà bệnh nhân đã xoá cuộc trò chuyện' })
  hiddenAppointments(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.conversations.hiddenAppointments(principal);
  }

  @Get('clinics')
  @ApiOperation({ summary: '[v2.9.2 NEW] Phòng khám mà bệnh nhân được phép nhắn tin' })
  clinics(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.conversations.eligibleClinics(principal);
  }

  @Get('conversations')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: '[v2.9.2 NEW] Hội thoại của chính bệnh nhân' })
  list(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.conversations.listMine(principal);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '[v2.9.2 NEW] Lấy hoặc tạo hội thoại với phòng khám, theo lịch khám nếu có',
  })
  start(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: StartConversationRequest,
    @Req() req: Request,
  ) {
    return this.conversations.getOrCreate(principal, dto, contextOf(req));
  }
}

@ApiTags('chat')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('admin')
@Controller({ path: 'chat', version: '1' })
export class StaffChatController {
  constructor(private readonly conversations: ChatConversationsService) {}

  @Get('inbox')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: '[v2.9.2 NEW] Hộp thư bệnh nhân của nhân viên' })
  inbox(@CurrentUser() principal: AuthenticatedPrincipal, @Query() query: ListInboxQuery) {
    return this.conversations.inbox(principal, query);
  }

  @Post('conversations/:conversationId/claim')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.2 NEW] Nhận hội thoại chưa có người phụ trách' })
  claim(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.conversations.claim(principal, id, contextOf(req));
  }

  @Get('conversations/:conversationId/transfer-targets')
  @ApiOperation({ summary: '[v2.9.2 NEW] Nhân viên có thể nhận chuyển hội thoại' })
  targets(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.transferTargets(principal, id);
  }

  @Post('conversations/:conversationId/transfer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.2 NEW] Chuyển hội thoại cho nhân viên khác' })
  transfer(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: TransferConversationRequest,
    @Req() req: Request,
  ) {
    return this.conversations.transfer(principal, id, dto.staffUserId, contextOf(req));
  }

  @Post('conversations/:conversationId/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.2 NEW] Đóng hội thoại' })
  close(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.conversations.setClosed(principal, id, true, contextOf(req));
  }

  @Post('conversations/:conversationId/reopen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.2 NEW] Mở lại hội thoại' })
  reopen(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.conversations.setClosed(principal, id, false, contextOf(req));
  }
}

/** Used by both portals; the service decides what the session may reach. */
@ApiTags('chat')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ path: 'chat', version: '1' })
export class ChatController {
  constructor(
    private readonly conversations: ChatConversationsService,
    private readonly messages: ChatMessagesService,
    private readonly attachments: ChatAttachmentsService,
  ) {}

  @Get('unread')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: '[v2.9.7 NEW] Tổng số tin chưa đọc (số đỏ trên menu)' })
  unread(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.messages.unreadTotal(principal);
  }

  @Post('conversations/:conversationId/messages/:messageId/pin')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.7 NEW] Ghim hoặc bỏ ghim một tin nhắn' })
  pin(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: PinRequest,
  ) {
    return this.messages.pin(principal, id, messageId, dto.pinned);
  }

  @Get('conversations/:conversationId')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: '[v2.9.2 NEW] Thông tin một hội thoại' })
  detail(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.detail(principal, id);
  }

  @Delete('conversations/:conversationId/messages/:messageId')
  @UseGuards(AccountThrottlerGuard)
  @Throttle(CHAT_SEND_LIMIT)
  @ApiOperation({ summary: '[v2.9.9 NEW] Người gửi xoá tin của mình (mất ở cả hai phía)' })
  removeMessage(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Req() req: Request,
  ) {
    return this.messages.remove(principal, id, messageId, contextOf(req));
  }

  @Delete('conversations/:conversationId')
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.9 NEW] Xoá cuộc trò chuyện ở phía người gọi' })
  removeConversation(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.conversations.remove(principal, id, contextOf(req));
  }

  @Get('conversations/:conversationId/messages')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({
    summary: '[v2.9.2 NEW] Tin nhắn sau afterSeq (polling) hoặc trước beforeSeq (tin cũ)',
  })
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Query() query: ListMessagesQuery,
  ) {
    return this.messages.list(principal, id, query);
  }

  @Post('conversations/:conversationId/messages')
  @UseGuards(AccountThrottlerGuard)
  @Throttle(CHAT_SEND_LIMIT)
  @ApiOperation({ summary: '[v2.9.2 NEW] Gửi tin nhắn (clientMessageId chống gửi trùng)' })
  send(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageRequest,
  ) {
    return this.messages.send(principal, id, dto);
  }

  @Post('conversations/:conversationId/read')
  @Throttle(CHAT_SYNC_LIMIT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.2 NEW] Đánh dấu đã đọc' })
  read(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: MarkReadRequest,
  ) {
    return this.messages.markRead(principal, id, dto.lastReadSeq);
  }

  @Post('conversations/:conversationId/messages/:messageId/reaction')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.4 NEW] Thả hoặc bỏ cảm xúc trên một tin nhắn' })
  react(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: ReactRequest,
  ) {
    return this.messages.react(principal, id, messageId, dto.emoji ?? null);
  }

  @Get('conversations/:conversationId/events')
  @ApiOperation({
    summary: '[v2.9.3 NEW] Luồng sự kiện (SSE): có thay đổi, đang soạn tin',
  })
  async events(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    await this.messages.stream(principal, id, res);
  }

  @Post('conversations/:conversationId/typing')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.3 NEW] Báo đang soạn tin' })
  typing(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.messages.typing(principal, id);
  }

  @Post('conversations/:conversationId/attachments')
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: '[v2.9.8 CHANGED] Tải lên ảnh hoặc tài liệu PDF/DOCX/XLSX/PPTX, tối đa 10 MB',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fileSize: MAX_CHAT_IMAGE_BYTES, fields: 0, parts: 2 },
    }),
  )
  upload(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer; originalname?: string } | undefined,
    @Req() req: Request,
  ) {
    return this.attachments.upload(principal, id, file, contextOf(req));
  }

  @Get('attachments/:attachmentId/content')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: '[v2.9.2 NEW] Nội dung ảnh (thành viên hội thoại); ?variant=thumb' })
  async content(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('attachmentId', ParseUUIDPipe) id: string,
    @Query('variant') variant: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const thumb = variant === 'thumb';
    const file = await this.attachments.read(principal, id, thumb, contextOf(req));
    const { bytes } = file;
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Length', String(bytes.length));
    // A document is never opened by the browser as a page of this origin.
    res.setHeader(
      'Content-Disposition',
      file.fileName ? attachmentHeader(file.fileName) : 'inline',
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(bytes);
  }

  @Delete('attachments/:attachmentId')
  @ApiOperation({ summary: '[v2.9.2 NEW] Xóa ảnh đã tải lên nhưng chưa gửi' })
  discard(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('attachmentId', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.attachments.discard(principal, id, contextOf(req));
  }
}
