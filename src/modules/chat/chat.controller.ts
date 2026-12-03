import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { AccountThrottlerGuard } from '../../core/security/account-throttler.guard';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ClinicalWrite } from '../../core/security/clinical-write.decorator';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { ChatConversationsService } from './chat-conversations.service';
import { ChatMessagesService } from './chat-messages.service';
import { ChatRequestContext } from './chat.types';
import {
  ListInboxQuery,
  ListMessagesQuery,
  MarkReadRequest,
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

  @Get('clinics')
  @ApiOperation({ summary: 'Phòng khám mà bệnh nhân được phép nhắn tin' })
  clinics(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.conversations.eligibleClinics(principal);
  }

  @Get('conversations')
  @ApiOperation({ summary: 'Hội thoại của chính bệnh nhân' })
  list(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.conversations.listMine(principal);
  }

  @Post('conversations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lấy hoặc tạo hội thoại với phòng khám' })
  start(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: StartConversationRequest,
    @Req() req: Request,
  ) {
    return this.conversations.getOrCreate(principal, dto.organizationId, contextOf(req));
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
  @ApiOperation({ summary: 'Hộp thư bệnh nhân của nhân viên' })
  inbox(@CurrentUser() principal: AuthenticatedPrincipal, @Query() query: ListInboxQuery) {
    return this.conversations.inbox(principal, query);
  }

  @Post('conversations/:conversationId/claim')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Nhận hội thoại chưa có người phụ trách' })
  claim(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.conversations.claim(principal, id, contextOf(req));
  }

  @Get('conversations/:conversationId/transfer-targets')
  @ApiOperation({ summary: 'Nhân viên có thể nhận chuyển hội thoại' })
  targets(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.transferTargets(principal, id);
  }

  @Post('conversations/:conversationId/transfer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Chuyển hội thoại cho nhân viên khác' })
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
  @ApiOperation({ summary: 'Đóng hội thoại' })
  close(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.conversations.setClosed(principal, id, true, contextOf(req));
  }

  @Post('conversations/:conversationId/reopen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mở lại hội thoại' })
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
  ) {}

  @Get('conversations/:conversationId')
  @ApiOperation({ summary: 'Thông tin một hội thoại' })
  detail(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
  ) {
    return this.conversations.detail(principal, id);
  }

  @Get('conversations/:conversationId/messages')
  @ApiOperation({ summary: 'Tin nhắn sau số thứ tự afterSeq (dùng để polling)' })
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Query() query: ListMessagesQuery,
  ) {
    return this.messages.list(principal, id, query);
  }

  @Post('conversations/:conversationId/messages')
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Gửi tin nhắn (clientMessageId chống gửi trùng)' })
  send(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageRequest,
  ) {
    return this.messages.send(principal, id, dto);
  }

  @Post('conversations/:conversationId/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Đánh dấu đã đọc' })
  read(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('conversationId', ParseUUIDPipe) id: string,
    @Body() dto: MarkReadRequest,
  ) {
    return this.messages.markRead(principal, id, dto.lastReadSeq);
  }
}
