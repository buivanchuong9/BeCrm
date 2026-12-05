import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { attachmentHeader } from '../chat/chat-document';
import { MAX_CHAT_IMAGE_BYTES } from '../chat/chat-image';
import { CHAT_SEND_LIMIT, CHAT_SYNC_LIMIT } from '../chat/chat-rate';
import { AccountThrottlerGuard } from '../../core/security/account-throttler.guard';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import {
  CreateGroupRequest,
  GroupMessageRequest,
  GroupMessagesQuery,
  GroupPinRequest,
  GroupReadRequest,
  GroupRemoveRequest,
  GroupRoleRequest,
  InviteRequest,
  RenameGroupRequest,
} from './staff-chat.dto';
import { StaffChatService } from './staff-chat.service';

type Principal = AuthenticatedPrincipal;
const tag = '[v2.9.5 NEW] ';

@ApiTags('staff-groups')
@ApiBearerAuth()
// Not marked @ClinicalWrite: group chat is staff talk, not a clinical record, and the
// director must be able to join and answer.
@Portal('admin')
@Controller({ path: 'staff-groups', version: '1' })
export class StaffGroupsController {
  constructor(private readonly groups: StaffChatService) {}

  @Get()
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: `${tag}Nhóm của tôi và lời mời đang chờ` })
  overview(@CurrentUser() principal: Principal) {
    return this.groups.overview(principal);
  }

  @Post()
  @ApiOperation({ summary: `${tag}Tạo nhóm nội bộ` })
  create(@CurrentUser() principal: Principal, @Body() dto: CreateGroupRequest) {
    return this.groups.create(principal, dto);
  }

  @Get(':groupId')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: `${tag}Thành viên của nhóm` })
  detail(@CurrentUser() principal: Principal, @Param('groupId', ParseUUIDPipe) id: string) {
    return this.groups.detail(principal, id);
  }

  @Patch(':groupId')
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.10 NEW] Đổi tên nhóm (trưởng hoặc phó nhóm)' })
  rename(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Body() dto: RenameGroupRequest,
  ) {
    return this.groups.rename(principal, id, dto.name);
  }

  @Get(':groupId/candidates')
  @ApiOperation({ summary: '[v2.9.6 NEW] Đồng nghiệp có thể mời, kèm ảnh đại diện' })
  candidates(@CurrentUser() principal: Principal, @Param('groupId', ParseUUIDPipe) id: string) {
    return this.groups.candidates(principal, id);
  }

  @Post(':groupId/invitations')
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: `${tag}Mời đồng nghiệp cùng phòng khám qua email` })
  invite(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Body() dto: InviteRequest,
  ) {
    return this.groups.invite(principal, id, dto.email);
  }

  @Post(':groupId/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: `${tag}Chấp nhận lời mời` })
  accept(@CurrentUser() principal: Principal, @Param('groupId', ParseUUIDPipe) id: string) {
    return this.groups.accept(principal, id);
  }

  @Post(':groupId/leave')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: `${tag}Từ chối lời mời hoặc rời nhóm` })
  leave(@CurrentUser() principal: Principal, @Param('groupId', ParseUUIDPipe) id: string) {
    return this.groups.leave(principal, id);
  }

  @Post(':groupId/members/:userId/remove')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.9 NEW] Xóa khỏi nhóm, có thể kèm chặn' })
  remove(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: GroupRemoveRequest,
  ) {
    return this.groups.remove(principal, id, userId, dto.ban);
  }

  @Post(':groupId/members/:userId/unban')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.9 NEW] Bỏ chặn' })
  unban(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.groups.unban(principal, id, userId);
  }

  @Post(':groupId/members/:userId/role')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.9 NEW] Phân vai trò (trưởng nhóm)' })
  setRole(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: GroupRoleRequest,
  ) {
    return this.groups.setRole(principal, id, userId, dto.role);
  }

  @Post(':groupId/members/:userId/direct')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.9 NEW] Mở tin nhắn riêng với thành viên' })
  direct(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.groups.direct(principal, id, userId);
  }

  @Post(':groupId/avatar')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.9 NEW] Đổi ảnh nhóm (trưởng hoặc phó nhóm)' })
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
  setAvatar(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    return this.groups.setAvatar(principal, id, file);
  }

  @Get(':groupId/messages')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: `${tag}Tin nhắn sau afterSeq` })
  messages(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Query() query: GroupMessagesQuery,
  ) {
    return this.groups.messages(
      principal,
      id,
      query.afterSeq,
      query.beforeSeq,
      query.delta === 'true',
    );
  }

  @Get(':groupId/events')
  @ApiOperation({ summary: '[v2.9.9 NEW] Luồng sự kiện (SSE) của nhóm: có thay đổi' })
  async events(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    await this.groups.stream(principal, id, res);
  }

  @Post(':groupId/messages')
  @UseGuards(AccountThrottlerGuard)
  @Throttle(CHAT_SEND_LIMIT)
  @ApiOperation({ summary: `${tag}Gửi tin, có thể tag thành viên` })
  send(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Body() dto: GroupMessageRequest,
  ) {
    return this.groups.send(principal, id, dto);
  }

  @Post(':groupId/messages/:messageId/pin')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.7 NEW] Ghim hoặc bỏ ghim tin trong nhóm' })
  pin(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Body() dto: GroupPinRequest,
  ) {
    return this.groups.pin(principal, id, messageId, dto.pinned);
  }

  @Delete(':groupId/messages/:messageId')
  @UseGuards(AccountThrottlerGuard)
  @Throttle(CHAT_SEND_LIMIT)
  @ApiOperation({ summary: '[v2.9.9 NEW] Người gửi xoá tin của mình (mất với mọi thành viên)' })
  removeMessage(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
  ) {
    return this.groups.removeMessage(principal, id, messageId);
  }

  @Delete(':groupId')
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.9 NEW] Trưởng nhóm xoá nhóm' })
  removeGroup(@CurrentUser() principal: Principal, @Param('groupId', ParseUUIDPipe) id: string) {
    return this.groups.removeGroup(principal, id);
  }

  @Post(':groupId/files')
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.8 NEW] Gửi ảnh hoặc tài liệu vào nhóm, tối đa 10 MB' })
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
  sendFile(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Query('clientMessageId', ParseUUIDPipe) clientMessageId: string,
    @UploadedFile() file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    return this.groups.sendFile(principal, id, clientMessageId, file);
  }

  @Get(':groupId/messages/:messageId/file')
  @ApiOperation({ summary: '[v2.9.8 NEW] Tải tệp của một tin nhắn nhóm' })
  async file(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Param('messageId', ParseUUIDPipe) messageId: string,
    @Res() res: Response,
  ) {
    const file = await this.groups.readFile(principal, id, messageId);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Length', String(file.bytes.length));
    res.setHeader('Content-Disposition', attachmentHeader(file.fileName));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(file.bytes);
  }

  @Post(':groupId/read')
  @Throttle(CHAT_SYNC_LIMIT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: `${tag}Đánh dấu đã đọc` })
  read(
    @CurrentUser() principal: Principal,
    @Param('groupId', ParseUUIDPipe) id: string,
    @Body() dto: GroupReadRequest,
  ) {
    return this.groups.read(principal, id, dto.lastReadSeq);
  }
}
