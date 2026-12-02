import { Body, Controller, Delete, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ApiNoContentResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../core/security/public.decorator';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import {
  ForbiddenAppError,
  UnauthorizedAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import {
  ApiCreatedEnvelope,
  ApiCreatedUnionEnvelope,
  ApiOkEnvelope,
} from '../../core/http/api-envelope.decorator';
import { AppConfiguration } from '../../core/configuration/configuration';
import { PolicyEngineService } from '../../common/authorization/policy-engine.service';
import { PERMISSIONS } from '../../common/authorization/permissions.catalog';
import { AuthService, LoginResult } from './auth.service';
import { RegistrationService } from './registration.service';
import { CreateSessionRequest, EndAllSessionsRequest } from './dto/create-session.dto';
import { CreateAccountRequest } from './dto/create-account.dto';
import { AcceptInvitationRequest } from './dto/invite-staff.dto';
import { StaffInvitationsService } from './staff-invitations.service';
import { TokenService } from './token.service';
import { SessionResponseDto } from './dto/responses/current-user-response.dto';
import { PasswordService } from './password.service';
import { UsersRepository } from './users.repository';
import { toCurrentUserResponse } from './user-response.mapper';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { PasswordResetService } from './password-reset.service';
import {
  PatientRegistrationResponseDto,
  StaffInvitationRegistrationResponseDto,
} from './dto/responses/registration-response.dto';
import { refreshCookieSecurityOptions, refreshCookieSetOptions } from './refresh-cookie.options';
import { refreshCookieName } from '../../core/security/portal-cookies';
import { PATIENT_PORTAL, PortalId } from '../../core/security/portals';
import { PortalOriginService } from '../../core/security/portal-origin.service';
import { defaultMessageFor } from '../../core/errors/error-codes';

class ForgotPasswordRequest {
  @ApiProperty({ example: 'user@dermahealth.vn', format: 'email' })
  @IsEmail()
  email!: string;
}
class ResetPasswordRequest {
  @ApiProperty({ description: 'One-time token from the password reset link.' })
  @IsString()
  token!: string;

  @ApiProperty({ minLength: 12, maxLength: 128 })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  newPassword!: string;
}

/** Session lifecycle modeled as a REST resource per docs/api.md section 25/26
 * ("Identity, current user, patients and consent"): sessions are created,
 * refreshed (a new session resource), and deleted — never verb-named RPC paths. */
@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly registrationService: RegistrationService,
    private readonly passwordService: PasswordService,
    private readonly passwordResetService: PasswordResetService,
    private readonly users: UsersRepository,
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly staffInvitations: StaffInvitationsService,
    private readonly tokenService: TokenService,
    private readonly policyEngine: PolicyEngineService,
    private readonly portals: PortalOriginService,
  ) {}

  /**
   * The ONE account-creation endpoint — not two. Marked `@Public()` so it's
   * reachable with no token at all, but it still reads an optional bearer
   * token to decide which of the two branches applies:
   *
   * - No valid token → anonymous self-registration. `role` must be absent
   *   (always becomes `patient`); `password`/`dob`/`gender`/`phone` are
   *   required. Auto-issues a session, same as before.
   * - Valid token, caller holds `user.invite` → staff invitation. `role`
   *   (from INVITABLE_ROLES — never `patient` or `super_administrator`) and
   *   `organizationId` are required; no `password` (the invitee sets one at
   *   `POST /auth/invitations/activation`). Returns the invitation, not a
   *   session — the caller creating the account isn't the one logging in.
   *
   * A single compromised/careless client can therefore never mint a
   * privileged account by simply omitting a header: the branch is decided
   * server-side from a cryptographically verified token, not a client-sent
   * flag.
   *
   * `@RequireIdempotencyKey()` covers a retried/double-submitted request that
   * reuses the same key (network timeout + client retry, or a caller that
   * deliberately reuses one key per logical submission). It does NOT by
   * itself stop two genuinely concurrent invites for the same email — a
   * double-click that generates two different keys looks like two distinct
   * requests here. That race is closed at the database layer instead: see
   * the partial unique index on staff_invitations(email) WHERE status =
   * 'pending' (migration 20260724110000) and the P2002 catch in
   * StaffInvitationsService#invite.
   */
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireIdempotencyKey()
  @ApiCreatedUnionEnvelope(PatientRegistrationResponseDto, StaffInvitationRegistrationResponseDto)
  @Post('registrations')
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: CreateAccountRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const principal = this.extractPrincipal(req);
    const context = { ip: req.ip, userAgent: req.header('user-agent'), requestId: req.requestId };

    if (principal) {
      await this.policyEngine.assert(principal, PERMISSIONS.USER_INVITE);
      if (!dto.role) {
        throw new ValidationAppError(
          [{ field: 'role', code: 'VALIDATION_FAILED' }],
          'Cần chọn vai trò khi tạo tài khoản nhân viên.',
        );
      }
      if (!dto.organizationId) {
        throw new ValidationAppError(
          [{ field: 'organizationId', code: 'VALIDATION_FAILED' }],
          'Cần chọn tổ chức khi tạo tài khoản nhân viên.',
        );
      }
      const invitation = await this.staffInvitations.invite(
        principal,
        {
          email: dto.email,
          displayName: dto.displayName ?? dto.name!,
          role: dto.role,
          organizationId: dto.organizationId,
          clinicLocationId: dto.clinicLocationId,
          departmentId: dto.departmentId,
        },
        context,
      );
      return { data: { mode: 'invited', ...invitation } };
    }

    if (this.portals.fromRequest(req) !== PATIENT_PORTAL) {
      throw new ForbiddenAppError('PORTAL_MISMATCH', defaultMessageFor('PORTAL_MISMATCH'));
    }
    if (dto.role) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Chỉ người đã đăng nhập và có quyền mới được chọn vai trò. Tự đăng ký luôn là tài khoản bệnh nhân.',
      );
    }
    if (!dto.password || !dto.dob || !dto.gender || !dto.phone) {
      throw new ValidationAppError(
        [
          { field: 'password', code: 'VALIDATION_ERROR', message: 'Cần nhập mật khẩu.' },
          { field: 'dob', code: 'VALIDATION_ERROR', message: 'Cần nhập ngày sinh.' },
          { field: 'gender', code: 'VALIDATION_ERROR', message: 'Cần chọn giới tính.' },
          { field: 'phone', code: 'VALIDATION_ERROR', message: 'Cần nhập số điện thoại.' },
        ].filter((d) => !dto[d.field as keyof CreateAccountRequest]),
        'Cần nhập đủ mật khẩu, ngày sinh, giới tính và số điện thoại để tự đăng ký.',
      );
    }
    const result = await this.registrationService.registerPatient(
      {
        email: dto.email,
        password: dto.password,
        displayName: dto.displayName ?? dto.name!,
        dob: dto.dob,
        gender: dto.gender,
        phone: dto.phone,
        address: dto.address,
        organizationId: dto.organizationId,
        organizationCode: dto.organizationCode,
      },
      context,
    );
    this.setRefreshCookie(res, result.portal, result.refreshToken, result.refreshTokenExpiresAt);
    return { data: { mode: 'registered', ...this.toSessionResponse(result) } };
  }

  private extractPrincipal(req: Request): AuthenticatedPrincipal | null {
    const header = req.header('authorization');
    if (!header?.startsWith('Bearer ')) return null;
    return this.tokenService.verifyAccessToken(header.slice('Bearer '.length));
  }

  // Sets a password to activate an account created by the invite branch of
  // `POST /auth/registrations` above — a follow-up activation step for an
  // already-created account, not a second account-creation entry point.
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('invitations/activation')
  @HttpCode(HttpStatus.NO_CONTENT)
  async activateInvitation(
    @Body() dto: AcceptInvitationRequest,
    @Req() req: Request,
  ): Promise<void> {
    await this.staffInvitations.activate(dto.token, dto.password, {
      ip: req.ip,
      userAgent: req.header('user-agent'),
      requestId: req.requestId,
    });
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiCreatedEnvelope(SessionResponseDto)
  @Post('sessions')
  @HttpCode(HttpStatus.CREATED)
  async createSession(
    @Body() dto: CreateSessionRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto.email, dto.password, dto.rememberMe, {
      portal: this.portals.fromRequest(req),
      ip: req.ip,
      userAgent: req.header('user-agent'),
      requestId: req.requestId,
    });
    this.setRefreshCookie(res, result.portal, result.refreshToken, result.refreshTokenExpiresAt);
    return { data: this.toSessionResponse(result) };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOkEnvelope(SessionResponseDto)
  @Post('session-refreshes')
  @HttpCode(HttpStatus.OK)
  async createSessionRefresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const portal = this.portals.fromRequest(req);
    const rawToken = portal ? this.readRefreshCookie(req, portal) : undefined;
    if (!rawToken) {
      throw new UnauthorizedAppError('AUTH_SESSION_EXPIRED', 'Không có phiên đăng nhập nào đang hoạt động.');
    }
    const result = await this.authService.refresh(rawToken, true, {
      portal,
      ip: req.ip,
      userAgent: req.header('user-agent'),
      requestId: req.requestId,
    });
    this.setRefreshCookie(res, result.portal, result.refreshToken, result.refreshTokenExpiresAt);
    return { data: this.toSessionResponse(result) };
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiNoContentResponse()
  @Delete('sessions/current')
  @HttpCode(HttpStatus.NO_CONTENT)
  async endCurrentSession(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const portal = this.portals.fromRequest(req);
    if (!portal) return;
    const rawToken = this.readRefreshCookie(req, portal);
    if (rawToken) {
      await this.authService.logout(rawToken, false, portal, req.requestId);
    }
    this.clearRefreshCookie(res, portal);
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  forgotPassword(@Body() dto: ForgotPasswordRequest, @Req() req: Request) {
    return this.passwordResetService.forgot(dto.email, req.requestId);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async resetPassword(@Body() dto: ResetPasswordRequest, @Req() req: Request): Promise<void> {
    await this.passwordResetService.reset(dto.token, dto.newPassword, req.requestId);
  }

  @Public()
  @ApiNoContentResponse()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Delete('sessions')
  @HttpCode(HttpStatus.NO_CONTENT)
  async endAllSessions(
    @Body() dto: EndAllSessionsRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    const portal = this.portals.fromRequest(req);
    if (!portal) return;
    const rawToken = this.readRefreshCookie(req, portal);
    if (!rawToken) {
      this.clearRefreshCookie(res, portal);
      return;
    }
    if (dto.password !== undefined) {
      const owner = await this.authService.findSessionOwnerPasswordHash(rawToken, portal);
      if (!owner || !(await this.passwordService.verify(owner, dto.password))) {
        throw new UnauthorizedAppError('AUTH_INVALID_CREDENTIALS', 'Mật khẩu không đúng.');
      }
    }
    await this.authService.logout(rawToken, true, portal, req.requestId);
    this.clearRefreshCookie(res, portal);
  }

  private toSessionResponse(result: LoginResult) {
    return {
      accessToken: result.accessToken,
      accessTokenExpiresAt: new Date(
        Date.now() + result.accessTokenExpiresInSeconds * 1000,
      ).toISOString(),
      user: toCurrentUserResponse(result.user, this.users.toMembershipScopes(result.user)),
    };
  }

  private readRefreshCookie(req: Request, portal: PortalId): string | undefined {
    const auth = this.config.get('auth', { infer: true });
    return req.cookies?.[refreshCookieName(portal, auth)];
  }

  private setRefreshCookie(res: Response, portal: PortalId, rawToken: string, expiresAt: Date) {
    const auth = this.config.get('auth', { infer: true });
    res.cookie(refreshCookieName(portal, auth), rawToken, refreshCookieSetOptions(auth, expiresAt));
  }

  private clearRefreshCookie(res: Response, portal: PortalId) {
    const auth = this.config.get('auth', { infer: true });
    res.clearCookie(refreshCookieName(portal, auth), refreshCookieSecurityOptions(auth));
  }
}
