import { StaffInvitationsService } from './staff-invitations.service';
import { PortalLinkService } from '../../core/security/portal-link.service';

jest.mock('argon2', () => ({}));

const origins = { user: 'https://user.example', admin: 'https://admin.example' };

describe('StaffInvitationsService activation links', () => {
  function build() {
    const prisma: any = {
      user: { findUnique: jest.fn(async () => null) },
      staffInvitation: {
        findFirst: jest.fn(async () => null),
        create: jest.fn(async ({ data }: any) => ({
          id: 'inv-1',
          email: data.email,
          displayName: data.displayName,
          role: data.role,
          expiresAt: new Date(),
        })),
      },
    };
    const audit: any = { write: jest.fn(async () => null) };
    const policy: any = { assertInOrganization: jest.fn(async () => undefined) };
    const links = new PortalLinkService({ get: () => origins } as never);
    return new StaffInvitationsService(prisma, {} as never, audit, policy, links);
  }

  const principal: any = { userId: 'u', memberships: [] };

  it.each(['doctor', 'receptionist', 'medical_administrator'])(
    'sends a %s invitation to the admin portal',
    async (role) => {
      const result = await build().invite(
        principal,
        { email: 'x@example.com', displayName: 'X', role, organizationId: 'org-1' } as never,
        {} as never,
      );
      expect(result.activationUrl.startsWith('https://admin.example/activate-account?token=')).toBe(true);
    },
  );

  it('sends an owner invitation to the admin portal', async () => {
    const result = await build().inviteOwner('o@example.com', 'O', 'org-1', 'u', {} as never);
    expect(result.activationUrl.startsWith('https://admin.example/activate-account?token=')).toBe(true);
  });
});
