import { PasswordResetService } from './password-reset.service';
import { PortalLinkService } from '../../core/security/portal-link.service';

jest.mock('argon2', () => ({}));

const origins = { user: 'https://user.example', admin: 'https://admin.example' };

function build(roles: string[]) {
  const tx: any = {
    passwordResetToken: {
      updateMany: jest.fn(async () => ({ count: 1 })),
      create: jest.fn(async () => undefined),
    },
    notification: { create: jest.fn(async () => undefined) },
    user: { update: jest.fn(async () => undefined) },
    refreshSession: { updateMany: jest.fn(async () => ({ count: 2 })) },
  };
  const prisma: any = {
    user: {
      findUnique: jest.fn(async () => ({
        id: 'user-1',
        status: 'active',
        memberships: roles.map((role) => ({ role })),
      })),
    },
    passwordResetToken: {
      findUnique: jest.fn(async () => ({
        id: 'tok-1',
        userId: 'user-1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      })),
    },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  tx.passwordResetToken.updateMany.mockResolvedValue({ count: 1 });
  const passwords: any = {
    assertAcceptablePassword: jest.fn(),
    hash: jest.fn(async () => 'new-hash'),
  };
  const audit: any = { write: jest.fn(async () => null) };
  const links = new PortalLinkService({ get: () => origins } as never);
  return { service: new PasswordResetService(prisma, passwords, audit, links), tx };
}

describe('PasswordResetService', () => {
  it.each([
    [['doctor'], 'https://admin.example/reset-password?token='],
    [['super_administrator'], 'https://admin.example/reset-password?token='],
    [['patient'], 'https://user.example/reset-password?token='],
    [[], 'https://user.example/reset-password?token='],
  ])('links an account with roles %j to the right portal', async (roles, prefix) => {
    const { service, tx } = build(roles);
    await service.forgot('a@example.com');
    const message: string = tx.notification.create.mock.calls[0][0].data.message;
    expect(message.startsWith(prefix)).toBe(true);
  });

  it('ends the sessions of the account on every portal, not one', async () => {
    const { service, tx } = build(['patient']);
    await service.reset('raw', 'N3w-password!');

    const where = tx.refreshSession.updateMany.mock.calls[0][0].where;
    expect(where).toEqual({ userId: 'user-1', revokedAt: null });
    expect(where).not.toHaveProperty('portal');
    expect(tx.refreshSession.updateMany.mock.calls[0][0].data.revokedReason).toBe('password_reset');
  });
});
