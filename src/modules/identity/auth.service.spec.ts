import { AuthService } from './auth.service';
import { AppError } from '../../core/errors/app-error';
import { PortalId } from '../../core/security/portals';

// auth.service pulls in password.service, which binds argon2's native module; the password
// service is mocked here so the native build is never needed.
jest.mock('argon2', () => ({}));

const REFRESH_TOKEN = 'raw-refresh-token';
const device = { ip: '203.0.113.7', userAgent: 'jest', requestId: 'req-1' };

function membership(role: string, organizationId = 'org-1') {
  return { organizationId, clinicLocationId: null, departmentId: null, role: role as never };
}

function userRow(roles: string[], overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-1',
    email: 'user@example.com',
    displayName: 'User',
    passwordHash: 'hash',
    status: 'active',
    lockedUntil: null,
    memberships: roles.map((role) => membership(role)),
    ...overrides,
  };
}

async function failure(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    return error as AppError;
  }
  throw new Error('Expected the call to be rejected');
}

const shape = (error: AppError) => ({ status: error.getStatus(), body: error.getResponse() });

describe('AuthService portal isolation', () => {
  let users: any;
  let refreshSessions: any;
  let passwordService: any;
  let tokenService: any;
  let audit: any;
  let loginAudit: any;
  let service: AuthService;
  let stored: ReturnType<typeof userRow> | null;

  const login = (portal: PortalId | null, email = 'user@example.com', password = 'pw') =>
    service.login(email, password, true, { ...device, portal });

  beforeEach(() => {
    stored = userRow(['patient']);
    users = {
      findByEmailWithMemberships: jest.fn(async () => stored),
      findByIdWithMemberships: jest.fn(async () => stored),
      toMembershipScopes: jest.fn((u: any) => u.memberships),
      registerFailedLogin: jest.fn(async () => undefined),
      resetFailedLogin: jest.fn(async () => undefined),
    };
    refreshSessions = {
      createFamily: jest.fn(async () => undefined),
      createInFamily: jest.fn(async () => undefined),
      findByTokenHash: jest.fn(),
      markRotated: jest.fn(async () => ({ count: 1 })),
      revoke: jest.fn(async () => undefined),
      revokeFamily: jest.fn(async () => undefined),
      revokeAllForUser: jest.fn(async () => undefined),
    };
    passwordService = {
      verify: jest.fn(async () => true),
      verifyDummy: jest.fn(async () => undefined),
    };
    tokenService = {
      signAccessToken: jest.fn(() => ({ token: 'access', expiresInSeconds: 600 })),
      issueRefreshToken: jest.fn(() => ({
        rawToken: 'new-refresh',
        tokenHash: 'new-hash',
        expiresAt: new Date(Date.now() + 60_000),
      })),
    };
    audit = { write: jest.fn(async () => null) };
    loginAudit = { record: jest.fn(async () => undefined) };
    service = new AuthService(
      users,
      refreshSessions,
      passwordService,
      tokenService,
      audit,
      loginAudit,
      { get: () => undefined } as never,
    );
  });

  describe('login', () => {
    it('signs a patient in to the user portal with only the patient role', async () => {
      const result = await login('user');

      expect(result.portal).toBe('user');
      expect(tokenService.signAccessToken).toHaveBeenCalledWith(
        'user-1',
        'user@example.com',
        'User',
        'user',
        [membership('patient')],
      );
      expect(refreshSessions.createFamily).toHaveBeenCalledWith(
        'user-1',
        'user',
        expect.anything(),
        device,
      );
      expect(loginAudit.record).toHaveBeenCalledWith(
        expect.objectContaining({ portal: 'user', category: 'success', userId: 'user-1' }),
      );
    });

    it('signs staff in to the admin portal', async () => {
      stored = userRow(['doctor', 'nurse']);
      const result = await login('admin');
      expect(result.portal).toBe('admin');
    });

    it('gives a dual-role account only the roles of the portal it used', async () => {
      stored = userRow(['patient', 'doctor']);

      await login('user');
      expect(tokenService.signAccessToken.mock.calls[0][4].map((m: any) => m.role)).toEqual([
        'patient',
      ]);

      await login('admin');
      expect(tokenService.signAccessToken.mock.calls[1][4].map((m: any) => m.role)).toEqual([
        'doctor',
      ]);
    });

    describe('every refusal returns the same response', () => {
      const scenarios: Array<[string, () => Promise<unknown>, () => void]> = [
        ['unknown account', () => login('user', 'nobody@example.com'), () => (stored = null)],
        ['wrong password', () => login('user'), () => passwordService.verify.mockResolvedValue(false)],
        ['inactive account', () => login('user'), () => (stored = userRow(['patient'], { status: 'suspended' }))],
        [
          'locked account',
          () => login('user'),
          () => (stored = userRow(['patient'], { lockedUntil: new Date(Date.now() + 60_000) })),
        ],
        ['missing Origin', () => login(null), () => undefined],
        ['patient on the admin portal', () => login('admin'), () => undefined],
        [
          'staff on the user portal',
          () => login('user'),
          () => (stored = userRow(['doctor'])),
        ],
      ];

      it.each(scenarios)('%s', async (_name, attempt, arrange) => {
        arrange();
        const refusal = shape(await failure(attempt()));

        // Reference: a plain wrong password.
        stored = userRow(['patient']);
        passwordService.verify.mockResolvedValue(false);
        const reference = shape(await failure(login('user')));

        expect(refusal).toEqual(reference);
        expect(refusal.status).toBe(401);
        expect(refusal.body).toMatchObject({ code: 'AUTH_INVALID_CREDENTIALS' });
      });
    });

    it('does not count a wrong-portal attempt as a failed login', async () => {
      await failure(login('admin'));
      expect(users.registerFailedLogin).not.toHaveBeenCalled();
      expect(users.resetFailedLogin).not.toHaveBeenCalled();
      expect(loginAudit.record).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'portal_role_mismatch', portal: 'admin' }),
      );
    });

    it('counts a wrong password', async () => {
      passwordService.verify.mockResolvedValue(false);
      await failure(login('user'));
      expect(users.registerFailedLogin).toHaveBeenCalledTimes(1);
    });

    it.each<[string, () => unknown, PortalId | null, string]>([
      ['unknown account', () => (stored = null), 'user', 'unknown_account'],
      ['inactive account', () => (stored = userRow(['patient'], { status: 'deactivated' })), 'user', 'inactive_account'],
      ['locked account', () => (stored = userRow(['patient'], { lockedUntil: new Date(Date.now() + 1e5) })), 'user', 'locked'],
      ['missing Origin', () => undefined, null, 'invalid_origin'],
    ])('keeps the timing profile and records why for %s', async (_n, arrange, portal, category) => {
      arrange();
      await failure(login(portal));
      expect(passwordService.verifyDummy).toHaveBeenCalledTimes(1);
      expect(passwordService.verify).not.toHaveBeenCalled();
      expect(loginAudit.record).toHaveBeenCalledWith(expect.objectContaining({ category }));
    });

    it('never issues tokens for a refused attempt', async () => {
      await failure(login('admin'));
      expect(tokenService.signAccessToken).not.toHaveBeenCalled();
      expect(refreshSessions.createFamily).not.toHaveBeenCalled();
    });
  });

  describe('refresh', () => {
    const session = (overrides: Record<string, unknown> = {}) => ({
      id: 'session-1',
      userId: 'user-1',
      familyId: 'family-1',
      portal: 'user',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      ...overrides,
    });
    const refresh = (portal: PortalId | null) =>
      service.refresh(REFRESH_TOKEN, true, { ...device, portal });

    it('keeps the portal of the session and re-derives roles from the database', async () => {
      refreshSessions.findByTokenHash.mockResolvedValue(session({ portal: 'admin' }));
      stored = userRow(['patient', 'receptionist']);

      const result = await refresh('admin');

      expect(result.portal).toBe('admin');
      expect(tokenService.signAccessToken).toHaveBeenCalledWith(
        'user-1',
        'user@example.com',
        'User',
        'admin',
        [membership('receptionist')],
      );
      expect(refreshSessions.createInFamily).toHaveBeenCalledWith(
        expect.any(String),
        'user-1',
        'admin',
        'family-1',
        expect.anything(),
        device,
      );
    });

    it('treats a session with no portal as expired and ends its family', async () => {
      refreshSessions.findByTokenHash.mockResolvedValue(session({ portal: null }));

      const error = await failure(refresh('user'));

      expect(error.getResponse()).toMatchObject({ code: 'AUTH_SESSION_EXPIRED' });
      expect(refreshSessions.revokeFamily).toHaveBeenCalledWith('family-1', 'portal_unbound');
      expect(tokenService.signAccessToken).not.toHaveBeenCalled();
    });

    it.each([
      ['admin', 'user'],
      [null, 'user'],
    ] as Array<[PortalId | null, string]>)(
      'refuses to move a %s request onto a %s session (portal can never change)',
      async (requestPortal, sessionPortal) => {
        refreshSessions.findByTokenHash.mockResolvedValue(session({ portal: sessionPortal as PortalId }));

        const error = await failure(refresh(requestPortal));

        expect(error.getResponse()).toMatchObject({ code: 'AUTH_SESSION_EXPIRED' });
        expect(refreshSessions.revokeFamily).toHaveBeenCalledWith('family-1', 'portal_mismatch');
        expect(refreshSessions.markRotated).not.toHaveBeenCalled();
        expect(tokenService.signAccessToken).not.toHaveBeenCalled();
        expect(audit.write).toHaveBeenCalledWith(
          expect.objectContaining({ action: 'auth.refresh.portal_denied' }),
        );
      },
    );

    it('ends the session when the account no longer holds a role for its portal', async () => {
      refreshSessions.findByTokenHash.mockResolvedValue(session({ portal: 'admin' }));
      stored = userRow(['patient']);

      const error = await failure(refresh('admin'));

      expect(error.getResponse()).toMatchObject({ code: 'AUTH_SESSION_EXPIRED' });
      expect(refreshSessions.revoke).toHaveBeenCalledWith('session-1', 'no_roles_for_portal');
    });
  });

  describe('logout of all sessions', () => {
    it("ends every session of the account on that portal, not only the presented login's family", async () => {
      refreshSessions.findByTokenHash.mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        familyId: 'family-1',
        portal: 'user',
        revokedAt: null,
      });

      await service.logout(REFRESH_TOKEN, true, 'user');

      expect(refreshSessions.revokeAllForUser).toHaveBeenCalledWith('user-1', 'user', 'logout_all');
      expect(refreshSessions.revokeFamily).not.toHaveBeenCalled();
    });

    it('does nothing when the cookie belongs to the other portal', async () => {
      refreshSessions.findByTokenHash.mockResolvedValue({ id: 's', userId: 'user-1', familyId: 'f', portal: 'admin', revokedAt: null });
      await service.logout(REFRESH_TOKEN, true, 'user');
      expect(refreshSessions.revokeAllForUser).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('ends a session only from its own portal', async () => {
      refreshSessions.findByTokenHash.mockResolvedValue({
        id: 'session-1',
        userId: 'user-1',
        familyId: 'family-1',
        portal: 'user',
        revokedAt: null,
      });

      await service.logout(REFRESH_TOKEN, false, 'admin');
      expect(refreshSessions.revoke).not.toHaveBeenCalled();

      await service.logout(REFRESH_TOKEN, false, 'user');
      expect(refreshSessions.revoke).toHaveBeenCalledWith('session-1', 'logout');
    });
  });
});
