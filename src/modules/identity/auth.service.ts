import { ConfigService } from '@nestjs/config';
import { AppConfiguration } from '../../core/configuration/configuration';
import { membershipsForSession } from '../../core/security/demo-mode';
import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { UnauthorizedAppError } from '../../core/errors/app-error';
import { AuditService } from '../../core/audit/audit.service';
import {
  PortalId,
  isPortalId,
} from '../../core/security/portals';
import { LoginAuditService, LoginFailureCategory } from './login-audit.service';
import { PasswordService } from './password.service';
import { TokenService, hashRefreshToken } from './token.service';
import { UsersRepository, UserWithMemberships } from './users.repository';
import { RefreshSessionsRepository, DeviceContext } from './refresh-sessions.repository';

const FAILED_LOGIN_LOCK_THRESHOLD = 5;
const FAILED_LOGIN_LOCK_MINUTES = 2;

/** Every sign-in refusal returns exactly this, whatever the real reason. */
function invalidCredentials(): UnauthorizedAppError {
  return new UnauthorizedAppError('AUTH_INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.');
}

function sessionExpired(): UnauthorizedAppError {
  return new UnauthorizedAppError(
    'AUTH_SESSION_EXPIRED',
    'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  );
}

/** Reason to refuse before the password is even compared, or null to proceed. */
function preflightFailure(
  user: UserWithMemberships | null,
  portal: PortalId | null,
): LoginFailureCategory | null {
  if (portal === null) return 'invalid_origin';
  if (!user) return 'unknown_account';
  if (!user.passwordHash || user.status !== 'active') return 'inactive_account';
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) return 'locked';
  return null;
}

type RequestContext = DeviceContext & { requestId?: string };

export interface LoginResult {
  portal: PortalId;
  accessToken: string;
  accessTokenExpiresInSeconds: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: UserWithMemberships;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly refreshSessions: RefreshSessionsRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly audit: AuditService,
    private readonly loginAudit: LoginAuditService,
    private readonly config: ConfigService<AppConfiguration, true>,
  ) {}

  private sessionMemberships(user: UserWithMemberships, portal: PortalId) {
    return membershipsForSession(
      this.users.toMembershipScopes(user),
      portal,
      user.email,
      this.config.get('demoMode', { infer: true }),
    );
  }

  async login(
    email: string,
    password: string,
    remember: boolean,
    context: RequestContext & { portal: PortalId | null },
  ): Promise<LoginResult> {
    const { portal, ...device } = context;
    const user = await this.users.findByEmailWithMemberships(email.toLowerCase());
    const refused = (category: LoginFailureCategory) =>
      this.loginAudit.record({ portal, userId: user?.id ?? null, email, category, context: device });

    // Every refusal is the same generic error (spec section 28: "Login uses
    // generic error"); the real reason only reaches the audit log.
    const early = preflightFailure(user, portal);
    if (early || !user || !user.passwordHash || !portal) {
      // SECURITY: do the same argon2id-cost work these branches would otherwise
      // skip, so a refusal takes comparable time to a wrong password — otherwise
      // the branches are distinguishable by timing despite identical bodies.
      await this.passwordService.verifyDummy(password);
      await refused(early ?? 'unknown_account');
      throw invalidCredentials();
    }

    if (!(await this.passwordService.verify(user.passwordHash, password))) {
      await this.users.registerFailedLogin(
        user.id,
        FAILED_LOGIN_LOCK_THRESHOLD,
        FAILED_LOGIN_LOCK_MINUTES,
      );
      await refused('bad_password');
      throw invalidCredentials();
    }

    // Wrong-portal attempts do not touch the failed-login counter: the password
    // was right, so counting them would only let someone lock a real user out.
    const memberships = this.sessionMemberships(user, portal);
    if (memberships.length === 0) {
      await refused('portal_role_mismatch');
      throw invalidCredentials();
    }

    await this.users.resetFailedLogin(user.id);

    const accessToken = this.tokenService.signAccessToken(
      user.id,
      user.email,
      user.displayName,
      portal,
      memberships,
    );
    const refreshToken = this.tokenService.issueRefreshToken(remember);
    await this.refreshSessions.createFamily(user.id, portal, refreshToken, device);
    await this.loginAudit.record({
      portal,
      userId: user.id,
      email,
      category: 'success',
      context: device,
    });

    return {
      portal,
      accessToken: accessToken.token,
      accessTokenExpiresInSeconds: accessToken.expiresInSeconds,
      refreshToken: refreshToken.rawToken,
      refreshTokenExpiresAt: refreshToken.expiresAt,
      user,
    };
  }

  async refresh(
    rawRefreshToken: string,
    remember: boolean,
    context: RequestContext & { portal: PortalId | null },
  ): Promise<LoginResult> {
    const { portal: requestPortal, ...device } = context;
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const session = await this.refreshSessions.findByTokenHash(tokenHash);

    if (!session) {
      throw sessionExpired();
    }

    if (session.revokedAt) {
      // Reuse of an already-rotated/revoked token: the whole family is compromised.
      await this.refreshSessions.revokeFamily(session.familyId, 'reuse_detected');
      await this.audit.write({
        actorId: session.userId,
        action: 'auth.refresh.reuse_detected',
        resourceType: 'refresh_session',
        resourceId: session.id,
        result: 'denied',
        ip: device.ip ?? null,
        userAgent: device.userAgent ?? null,
        requestId: device.requestId ?? null,
      });
      throw new UnauthorizedAppError(
        'AUTH_REFRESH_REUSED',
        'Phiên đăng nhập không còn an toàn và đã bị hủy. Vui lòng đăng nhập lại.',
      );
    }

    if (session.expiresAt.getTime() < Date.now()) {
      throw sessionExpired();
    }

    // The portal is fixed when the session is created and can never change. A
    // session without one predates portals; one presented from the other portal
    // is suspicious. Both end the whole family.
    const portal = isPortalId(session.portal) ? session.portal : null;
    if (portal === null || portal !== requestPortal) {
      await this.refreshSessions.revokeFamily(
        session.familyId,
        portal === null ? 'portal_unbound' : 'portal_mismatch',
      );
      await this.audit.write({
        actorId: session.userId,
        action: 'auth.refresh.portal_denied',
        resourceType: 'refresh_session',
        resourceId: session.id,
        result: 'denied',
        reason: portal === null ? 'portal_unbound' : 'portal_mismatch',
        afterRedacted: { sessionPortal: portal, requestPortal },
        ip: device.ip ?? null,
        userAgent: device.userAgent ?? null,
        requestId: device.requestId ?? null,
      });
      throw sessionExpired();
    }

    const user = await this.users.findByIdWithMemberships(session.userId);
    if (!user || user.status !== 'active') {
      await this.refreshSessions.revoke(session.id, 'user_inactive');
      throw sessionExpired();
    }
    // Roles may have changed since sign-in: always re-derive them from the database.
    const memberships = this.sessionMemberships(user, portal);
    if (memberships.length === 0) {
      await this.refreshSessions.revoke(session.id, 'no_roles_for_portal');
      throw sessionExpired();
    }

    // SECURITY FIX: rotation must be atomic. Previously this created the new
    // session first and marked the old one rotated after, with no locking
    // between the earlier `findByTokenHash` read and this write — two
    // concurrent requests presenting the same still-valid token would both
    // pass the read, both create a child session, and reuse detection would
    // never fire. Now the old session is atomically claimed (CAS on
    // `revokedAt: null`) *before* any new session is created; the request
    // that loses the race is treated as reuse, exactly like presenting an
    // already-rotated token, which invalidates the whole family.
    const newSessionId = randomUUID();
    const rotated = await this.refreshSessions.markRotated(session.id, newSessionId);
    if (rotated.count === 0) {
      await this.refreshSessions.revokeFamily(session.familyId, 'reuse_detected');
      await this.audit.write({
        actorId: session.userId,
        action: 'auth.refresh.reuse_detected',
        resourceType: 'refresh_session',
        resourceId: session.id,
        result: 'denied',
        reason: 'concurrent_rotation_race',
        ip: device.ip ?? null,
        userAgent: device.userAgent ?? null,
        requestId: device.requestId ?? null,
      });
      throw new UnauthorizedAppError(
        'AUTH_REFRESH_REUSED',
        'Phiên đăng nhập không còn an toàn và đã bị hủy. Vui lòng đăng nhập lại.',
      );
    }

    const accessToken = this.tokenService.signAccessToken(
      user.id,
      user.email,
      user.displayName,
      portal,
      memberships,
    );
    const newRefreshToken = this.tokenService.issueRefreshToken(remember);
    await this.refreshSessions.createInFamily(
      newSessionId,
      user.id,
      portal,
      session.familyId,
      newRefreshToken,
      device,
    );

    return {
      portal,
      accessToken: accessToken.token,
      accessTokenExpiresInSeconds: accessToken.expiresInSeconds,
      refreshToken: newRefreshToken.rawToken,
      refreshTokenExpiresAt: newRefreshToken.expiresAt,
      user,
    };
  }

  async logout(
    rawRefreshToken: string,
    allDevices: boolean,
    portal: PortalId,
    requestId?: string,
  ): Promise<void> {
    const tokenHash = hashRefreshToken(rawRefreshToken);
    const session = await this.refreshSessions.findByTokenHash(tokenHash);
    // A portal can only end its own sessions.
    if (!session || session.portal !== portal) {
      return;
    }
    if (allDevices) {
      await this.refreshSessions.revokeAllForUser(session.userId, portal, 'logout_all');
    } else if (!session.revokedAt) {
      await this.refreshSessions.revoke(session.id, 'logout');
    }
    await this.audit.write({
      actorId: session.userId,
      action: allDevices ? 'auth.logout_all' : 'auth.logout',
      resourceType: 'refresh_session',
      resourceId: session.id,
      result: 'success',
      requestId: requestId ?? null,
    });
  }

  /** Used only by DELETE /auth/sessions' optional password re-confirmation. */
  async findSessionOwnerPasswordHash(
    rawRefreshToken: string,
    portal: PortalId,
  ): Promise<string | null> {
    const session = await this.refreshSessions.findByTokenHash(hashRefreshToken(rawRefreshToken));
    if (!session || session.portal !== portal) return null;
    const user = await this.users.findByIdWithMemberships(session.userId);
    return user?.passwordHash ?? null;
  }
}
