import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { PERMISSIONS } from '../../common/authorization/permissions.catalog';
import { RequirePermission } from '../../common/authorization/require-permission.decorator';
import { AccountThrottlerGuard } from '../../core/security/account-throttler.guard';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { GrantStaffRoleRequest, RevokeStaffRoleRequest } from './dto/staff-role.dto';
import { StaffRolesService } from './staff-roles.service';

const context = (req: Request) => ({
  requestId: req.requestId,
  ip: req.ip,
  userAgent: req.header('user-agent'),
});

@ApiTags('owner-staff-roles')
@Portal('admin')
@Controller({ path: 'owner/staff-roles', version: '1' })
export class StaffRolesController {
  constructor(private readonly roles: StaffRolesService) {}

  @RequirePermission(PERMISSIONS.USER_ROLE_ASSIGN)
  @Get()
  @ApiOperation({ summary: '[v2.9.9 NEW] Bảng phân vai trò nhân sự' })
  async board(@CurrentUser() principal: AuthenticatedPrincipal, @Query('search') search?: string) {
    return {
      data: await this.roles.board(principal, typeof search === 'string' ? search : ''),
    };
  }

  @RequirePermission(PERMISSIONS.USER_ROLE_ASSIGN)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.9 NEW] Cấp vai trò nhân sự, cần mã xác thực' })
  async grant(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: GrantStaffRoleRequest,
    @Req() req: Request,
  ) {
    return { data: await this.roles.grant(principal, dto, context(req)) };
  }

  @RequirePermission(PERMISSIONS.USER_ROLE_ASSIGN)
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('revocations')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[v2.9.9 NEW] Thu hồi vai trò nhân sự, cần mã xác thực' })
  async revoke(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: RevokeStaffRoleRequest,
    @Req() req: Request,
  ) {
    return { data: await this.roles.revoke(principal, dto, context(req)) };
  }
}
