import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { PolicyEngineService } from './policy-engine.service';

const principal = (...roles: Array<[string, string]>): AuthenticatedPrincipal => ({
  userId: 'u1',
  email: 'u@example.com',
  displayName: 'U',
  portal: 'admin',
  memberships: roles.map(([role, organizationId]) => ({
    organizationId,
    clinicLocationId: null,
    departmentId: null,
    role: role as never,
  })),
});

describe('PolicyEngineService.assertInOrganization', () => {
  const engine = () =>
    new PolicyEngineService({
      rolePermission: {
        findMany: jest.fn(async () => [
          { role: 'medical_administrator', permissionCode: 'user.invite' },
          { role: 'super_administrator', permissionCode: 'user.invite' },
        ]),
      },
    } as never);

  it('accepts a role that grants the permission in that organization', async () => {
    await expect(
      engine().assertInOrganization(principal(['medical_administrator', 'org-a']), 'user.invite', 'org-a'),
    ).resolves.toBeUndefined();
  });

  it('refuses a permission that comes from a role held in a different organization', async () => {
    // Administrator in org-a, merely a doctor in org-b: org-b must not be administrable.
    await expect(
      engine().assertInOrganization(
        principal(['medical_administrator', 'org-a'], ['doctor', 'org-b']),
        'user.invite',
        'org-b',
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('does not tie super_administrator to one organization', async () => {
    await expect(
      engine().assertInOrganization(principal(['super_administrator', 'org-a']), 'user.invite', 'org-z'),
    ).resolves.toBeUndefined();
  });
});
