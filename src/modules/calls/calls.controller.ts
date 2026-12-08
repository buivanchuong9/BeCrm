import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AccountThrottlerGuard } from '../../core/security/account-throttler.guard';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { CallsService } from './calls.service';

type Principal = AuthenticatedPrincipal;
// Every open page asks for ringing calls, and a whole clinic can share one address.
const READ = { default: { limit: 600, ttl: 60_000 } };
const ACT = { default: { limit: 60, ttl: 60_000 } };
const tag = '[v2.9.13 NEW] ';

// No route here takes @RequireIdempotencyKey: a replay store must never hold a token.
@ApiTags('calls')
@ApiBearerAuth()
@UseGuards(AccountThrottlerGuard)
@Portal('user')
@Controller({ path: 'calls/my', version: '1' })
export class PatientCallsController {
  constructor(private readonly calls: CallsService) {}

  @Get('incoming')
  @Throttle(READ)
  @ApiOperation({ summary: `${tag}Cuộc gọi đang đổ chuông cho tôi` })
  incoming(@CurrentUser() p: Principal) {
    return this.calls.incoming(p);
  }

  @Get('conversations/:conversationId')
  @Throttle(READ)
  @ApiOperation({ summary: `${tag}Cuộc gọi đang mở của một hội thoại` })
  conversation(@CurrentUser() p: Principal, @Param('conversationId', ParseUUIDPipe) id: string) {
    return this.calls.conversationState(p, id);
  }

  @Get(':callId')
  @Throttle(READ)
  @ApiOperation({ summary: `${tag}Trạng thái cuộc gọi` })
  context(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.context(p, id);
  }

  @Post(':callId/answer')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Trả lời cuộc gọi` })
  answer(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.answer(p, id);
  }

  @Post(':callId/decline')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Từ chối cuộc gọi` })
  decline(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.decline(p, id);
  }

  @Post(':callId/access-tokens')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Thông tin vào cuộc gọi (ngắn hạn)` })
  accessToken(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.issueAccess(p, id);
  }

  @Post(':callId/leave')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Cúp máy` })
  leave(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.leave(p, id);
  }
}

// Not @ClinicalWrite: staff groups include the director, and patient conversations
// already refuse that account (see ChatAccessService).
@ApiTags('calls')
@ApiBearerAuth()
@UseGuards(AccountThrottlerGuard)
@Portal('admin')
@Controller({ path: 'calls/staff', version: '1' })
export class StaffCallsController {
  constructor(private readonly calls: CallsService) {}

  @Get('incoming')
  @Throttle(READ)
  @ApiOperation({ summary: `${tag}Cuộc gọi nhóm đang đổ chuông cho tôi` })
  incoming(@CurrentUser() p: Principal) {
    return this.calls.incoming(p);
  }

  @Get('conversations/:conversationId')
  @Throttle(READ)
  @ApiOperation({ summary: `${tag}Nút gọi của một hội thoại bệnh nhân` })
  conversation(@CurrentUser() p: Principal, @Param('conversationId', ParseUUIDPipe) id: string) {
    return this.calls.conversationState(p, id);
  }

  @Post('conversations/:conversationId')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Người phụ trách gọi bệnh nhân` })
  callPatient(@CurrentUser() p: Principal, @Param('conversationId', ParseUUIDPipe) id: string) {
    return this.calls.startForConversation(p, id);
  }

  @Get('groups/:groupId')
  @Throttle(READ)
  @ApiOperation({ summary: `${tag}Nút gọi của một nhóm nội bộ` })
  group(@CurrentUser() p: Principal, @Param('groupId', ParseUUIDPipe) id: string) {
    return this.calls.groupState(p, id);
  }

  @Post('groups/:groupId')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Gọi nhóm nội bộ (tối đa 5 người)` })
  callGroup(@CurrentUser() p: Principal, @Param('groupId', ParseUUIDPipe) id: string) {
    return this.calls.startForGroup(p, id);
  }

  @Get(':callId')
  @Throttle(READ)
  @ApiOperation({ summary: `${tag}Trạng thái cuộc gọi` })
  context(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.context(p, id);
  }

  @Post(':callId/answer')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Trả lời cuộc gọi` })
  answer(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.answer(p, id);
  }

  @Post(':callId/decline')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Từ chối cuộc gọi` })
  decline(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.decline(p, id);
  }

  @Post(':callId/access-tokens')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Thông tin vào cuộc gọi (ngắn hạn)` })
  accessToken(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.issueAccess(p, id);
  }

  @Post(':callId/leave')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Rời cuộc gọi` })
  leave(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.leave(p, id);
  }

  @Post(':callId/end')
  @HttpCode(HttpStatus.OK)
  @Throttle(ACT)
  @ApiOperation({ summary: `${tag}Người bắt đầu kết thúc cuộc gọi cho mọi người` })
  end(@CurrentUser() p: Principal, @Param('callId', ParseUUIDPipe) id: string) {
    return this.calls.end(p, id);
  }
}
