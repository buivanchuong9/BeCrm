import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Patch,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { IsString, Length } from 'class-validator';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ApiOkEnvelope } from '../../core/http/api-envelope.decorator';
import { UsersRepository } from './users.repository';
import { UserPreferencesRepository } from './user-preferences.repository';
import { NotFoundAppError } from '../../core/errors/app-error';
import { toCurrentUserResponse } from './user-response.mapper';
import { CurrentUserResponseDto } from './dto/responses/current-user-response.dto';
import { UserPreferenceResponseDto } from './dto/responses/user-preference-response.dto';
import { UpdateCurrentUserRequest } from './dto/update-current-user.dto';
import { UpsertUserPreferenceRequest } from './dto/upsert-preferences.dto';
import { MfaService } from './mfa/mfa.service';
import { PrismaService } from '../../core/database/prisma.service';
import { ObjectStorageService } from '../../core/storage/object-storage.service';
import { Portal } from '../../core/security/portal.decorator';
import { hasDemoFullAccess } from '../../core/security/demo-mode';
import { UserAccessService } from './user-access.service';
import { PolicyEngineService } from '../../common/authorization/policy-engine.service';
import { MyPermissionsResponseDto } from './dto/responses/my-permissions-response.dto';

class MfaCodeRequest {
  @ApiProperty({
    description: 'Current 6-digit TOTP code from the account authenticator.',
    example: '123456',
    minLength: 6,
    maxLength: 6,
  })
  @IsString()
  @Length(6, 6)
  code!: string;
}

@ApiTags('me')
@Portal('user', 'admin')
@Controller({ path: 'me', version: '1' })
export class MeController {
  constructor(
    private readonly users: UsersRepository,
    private readonly preferences: UserPreferencesRepository,
    private readonly mfa: MfaService,
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorageService,
    private readonly access: UserAccessService,
    private readonly policyEngine: PolicyEngineService,
  ) {}

  private async responseWithAvatar(
    user: Awaited<ReturnType<UsersRepository['findByIdWithMemberships']>>,
  ) {
    if (!user) throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    const upload = user.avatarFileId
      ? await this.prisma.uploadObject.findFirst({
          where: {
            id: user.avatarFileId,
            ownerId: user.id,
            context: 'avatar',
            status: 'confirmed',
          },
        })
      : null;
    // A missing or temporarily unavailable object store must not take down
    // GET /me (and therefore the entire authenticated application). Uploads
    // fail explicitly at their own endpoints; profile reads degrade to no
    // server avatar so the client can use its local cache.
    const avatarUrl = upload ? this.storage.signApiDownload(upload.id, upload.storageKey) : null;
    return toCurrentUserResponse(user, this.users.toMembershipScopes(user), avatarUrl);
  }

  @ApiOkEnvelope(CurrentUserResponseDto)
  @Get()
  async getProfile(@CurrentUser() principal: AuthenticatedPrincipal) {
    const user = await this.users.findByIdWithMemberships(principal.userId);
    if (!user) {
      throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    }
    return {
      data: { ...(await this.responseWithAvatar(user)), demoFullAccess: hasDemoFullAccess(principal) },
    };
  }

  @ApiOkEnvelope(CurrentUserResponseDto)
  @Patch()
  async updateProfile(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: UpdateCurrentUserRequest,
  ) {
    if (dto.avatarFileId !== undefined) {
      await this.access.assertAvatarUpload(principal.userId, dto.avatarFileId);
    }
    const updated = await this.users.updateProfile(principal.userId, dto.version, {
      ...(dto.displayName !== undefined || dto.name !== undefined
        ? { displayName: dto.displayName ?? dto.name }
        : {}),
      ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      ...(dto.avatarFileId !== undefined ? { avatarFileId: dto.avatarFileId } : {}),
    });
    return {
      data: {
        ...(await this.responseWithAvatar(updated)),
        demoFullAccess: hasDemoFullAccess(principal),
      },
    };
  }

  // Polled every 10 seconds by each open tab, and tabs behind one clinic NAT
  // share a rate-limit bucket, so the default limit is too low here.
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ApiOperation({
    summary: '[v2.9.1 NEW] Quyền đang có hiệu lực của chính tôi',
    description:
      'Gồm quyền của mọi vai trò mà người gọi giữ, đọc trực tiếp từ dữ liệu hiện tại. Mọi vai trò đã đăng nhập đều gọi được.',
  })
  @ApiOkEnvelope(MyPermissionsResponseDto)
  @Header('Cache-Control', 'no-store')
  @Get('permissions')
  async getPermissions(@CurrentUser() principal: AuthenticatedPrincipal) {
    return { data: { permissions: await this.policyEngine.grantsFor(principal) } };
  }

  @ApiOkEnvelope(UserPreferenceResponseDto)
  @Get('preferences')
  async getPreferences(@CurrentUser() principal: AuthenticatedPrincipal) {
    const preference = await this.preferences.findOrDefault(principal.userId);
    return { data: this.toPreferenceResponse(preference) };
  }

  @ApiOkEnvelope(UserPreferenceResponseDto)
  @Put('preferences')
  async putPreferences(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: UpsertUserPreferenceRequest,
  ) {
    const updated = await this.preferences.upsert(principal.userId, dto.version, {
      locale: dto.locale,
      timezone: dto.timezone,
      dateFormat: dto.dateFormat,
      theme: dto.theme,
      notificationChannels: { ...dto.notificationChannels },
      deviceSettings: { ...dto.deviceSettings },
    });
    return { data: this.toPreferenceResponse(updated) };
  }

  // MFA: enroll (get a secret + otpauth:// URI, not yet active) →
  // confirm (prove a live code, activates) → disable (requires a live code).
  // Each of the 4 platform Owners is expected to enroll their own — break-
  // glass and dangerous-action approval both require it (docs permission
  // model box 2 "MFA riêng").
  @ApiOkEnvelope(CurrentUserResponseDto)
  @Post('mfa')
  @HttpCode(HttpStatus.OK)
  async beginMfaEnrollment(@CurrentUser() principal: AuthenticatedPrincipal) {
    const result = await this.mfa.beginEnrollment(principal.userId, principal.email);
    return { data: result };
  }

  // SECURITY HARDENING: a 6-digit TOTP code is only ~10^6 possibilities;
  // this previously relied solely on the global default throttle
  // (RATE_LIMIT_MAX, 100/60s) which is not tight enough for a per-account
  // code-guessing endpoint. Matches the tighter throttle already used for
  // login/reset-password.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('mfa/confirmations')
  async confirmMfaEnrollment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: MfaCodeRequest,
    @Req() req: Request,
  ): Promise<void> {
    await this.mfa.confirmEnrollment(principal.userId, dto.code, {
      requestId: req.requestId,
      ip: req.ip,
      userAgent: req.header('user-agent'),
    });
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('mfa')
  async disableMfa(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: MfaCodeRequest,
    @Req() req: Request,
  ): Promise<void> {
    await this.mfa.disable(principal.userId, dto.code, {
      requestId: req.requestId,
      ip: req.ip,
      userAgent: req.header('user-agent'),
    });
  }

  private toPreferenceResponse(preference: {
    userId: string;
    locale: string;
    timezone: string;
    dateFormat: string;
    theme: string;
    notificationChannels: unknown;
    deviceSettings: unknown;
    version: number;
    updatedAt: Date;
  }) {
    return {
      userId: preference.userId,
      locale: preference.locale,
      timezone: preference.timezone,
      dateFormat: preference.dateFormat,
      theme: preference.theme,
      notificationChannels: preference.notificationChannels,
      deviceSettings: preference.deviceSettings,
      version: preference.version,
      updatedAt: preference.updatedAt.toISOString(),
    };
  }
}
