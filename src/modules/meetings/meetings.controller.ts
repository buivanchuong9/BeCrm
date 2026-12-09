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
  Req,
  UseFilters,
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
import { Public } from '../../core/security/public.decorator';
import { MeetingWebhookService } from './meeting-webhook.service';
import { MeetingService } from './meeting.service';
import { InviteParticipantDto } from './dto/invite-participant.dto';
import { MeetingDenialFilter } from './meeting-denial.filter';
import { MeetingRosterService } from './meeting-roster.service';
import { contextOf } from './meeting.types';

// These apply per account and per IP address, and a whole clinic can share one address.
/** The appointment screen polls the status while someone waits. */
const STATUS_LIMIT = { default: { limit: 240, ttl: 60_000 } };
const ACTION_LIMIT = { default: { limit: 60, ttl: 60_000 } };

// No route here takes @RequireIdempotencyKey: a replay store must never hold a token.
@ApiTags('meetings')
@ApiBearerAuth()
@ClinicalWrite()
@UseGuards(AccountThrottlerGuard)
@UseFilters(MeetingDenialFilter)
@Portal('user')
@Controller({ path: 'meetings/my', version: '1' })
export class PatientMeetingController {
  constructor(private readonly meetings: MeetingService) {}

  @Get('appointments/:appointmentId')
  @Throttle(STATUS_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Trạng thái gọi video của một lịch hẹn của mình' })
  describe(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
    @Req() req: Request,
  ) {
    return this.meetings.describe(principal, 'user', appointmentId, contextOf(req));
  }

  @Post(':meetingId/access-tokens')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Bệnh nhân lấy thông tin vào cuộc gọi (ngắn hạn)' })
  accessToken(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.meetings.issueAccess(principal, 'user', meetingId, contextOf(req));
  }

  @Post(':meetingId/admit')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({
    summary: 'Cho kết nối hiện tại quyền gửi và nhận hình, tiếng sau khi kiểm tra lại chỗ ngồi',
  })
  admit(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.meetings.admit(principal, 'user', meetingId, contextOf(req));
  }

  @Post(':meetingId/leave')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Bệnh nhân rời cuộc gọi' })
  leave(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.meetings.leave(principal, 'user', meetingId, contextOf(req));
  }
}

@ApiTags('meetings')
@ApiBearerAuth()
@ClinicalWrite()
@UseGuards(AccountThrottlerGuard)
@UseFilters(MeetingDenialFilter)
@Portal('admin')
@Controller({ path: 'meetings/staff', version: '1' })
export class StaffMeetingController {
  constructor(
    private readonly meetings: MeetingService,
    private readonly roster: MeetingRosterService,
  ) {}

  @Get('invitations')
  @Throttle(STATUS_LIMIT)
  @ApiOperation({ summary: '[v2.9.12 NEW] Cuộc gọi đang mở mà nhân viên được mời vào' })
  invitations(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.roster.invitations(principal);
  }

  @Get(':meetingId/candidates')
  @Throttle(STATUS_LIMIT)
  @ApiOperation({ summary: '[v2.9.12 NEW] Bác sĩ, điều dưỡng chủ trì có thể mời' })
  candidates(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.roster.candidates(principal, meetingId, contextOf(req));
  }

  @Post(':meetingId/participants')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.12 NEW] Chủ trì mời thêm người (tối đa 5 người mỗi cuộc)' })
  invite(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() body: InviteParticipantDto,
    @Req() req: Request,
  ) {
    return this.roster.invite(principal, meetingId, body.userId, contextOf(req));
  }

  @Delete(':meetingId/participants/:participantId')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.12 NEW] Chủ trì mời một người được mời ra khỏi cuộc gọi' })
  remove(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Param('participantId', ParseUUIDPipe) participantId: string,
    @Req() req: Request,
  ) {
    return this.roster.remove(principal, meetingId, participantId, contextOf(req));
  }

  @Get('appointments/:appointmentId')
  @Throttle(STATUS_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Trạng thái gọi video của lịch hẹn (bác sĩ phụ trách)' })
  describe(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
    @Req() req: Request,
  ) {
    return this.meetings.describe(principal, 'admin', appointmentId, contextOf(req));
  }

  @Post('appointments/:appointmentId')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Bác sĩ phụ trách bắt đầu cuộc gọi' })
  start(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
    @Req() req: Request,
  ) {
    return this.meetings.start(principal, appointmentId, contextOf(req));
  }

  @Post(':meetingId/access-tokens')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Bác sĩ lấy thông tin vào cuộc gọi (ngắn hạn)' })
  accessToken(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.meetings.issueAccess(principal, 'admin', meetingId, contextOf(req));
  }

  @Post(':meetingId/admit')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({
    summary: 'Cho kết nối hiện tại quyền gửi và nhận hình, tiếng sau khi kiểm tra lại chỗ ngồi',
  })
  admit(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.meetings.admit(principal, 'admin', meetingId, contextOf(req));
  }

  @Post(':meetingId/leave')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Bác sĩ tạm rời, cuộc gọi vẫn mở' })
  leave(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.meetings.leave(principal, 'admin', meetingId, contextOf(req));
  }

  @Post(':meetingId/end')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACTION_LIMIT)
  @ApiOperation({ summary: '[v2.9.11 NEW] Bác sĩ kết thúc cuộc gọi cho cả hai bên' })
  end(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Req() req: Request,
  ) {
    return this.meetings.end(principal, meetingId, contextOf(req));
  }
}

/** Called by the media server. Authenticated by its signature over the raw body. */
@ApiTags('meetings')
@Controller({ path: 'meeting-provider', version: '1' })
export class MeetingProviderController {
  constructor(private readonly webhooks: MeetingWebhookService) {}

  @Public()
  @Post('webhooks')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({ summary: '[v2.9.11 NEW] Webhook từ máy chủ LiveKit' })
  receive(@Req() req: Request) {
    return this.webhooks.receive(req.body, req.header('authorization'));
  }
}
