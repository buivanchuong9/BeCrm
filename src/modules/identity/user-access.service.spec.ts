import { AppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { UserAccessService } from './user-access.service';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

const principal = (
  userId: string,
  ...roles: Array<[string, string?]>
): AuthenticatedPrincipal => ({
  userId,
  email: `${userId}@example.com`,
  displayName: userId,
  portal: 'admin',
  memberships: roles.map(([role, organizationId = ORG_A]) => ({
    organizationId,
    clinicLocationId: null,
    departmentId: null,
    role: role as never,
  })),
});

async function failure(promise: Promise<unknown>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    return error as AppError;
  }
  throw new Error('Expected the call to be rejected');
}
const codeOf = (error: AppError) => (error.getResponse() as { code: string }).code;

describe('UserAccessService', () => {
  let prisma: any;
  let service: UserAccessService;
  // Active memberships of the target account.
  let targetMemberships: Array<{ organizationId: string; role: string }>;

  beforeEach(() => {
    targetMemberships = [{ organizationId: ORG_A, role: 'doctor' }];
    prisma = {
      userMembership: { findMany: jest.fn(async () => targetMemberships) },
      uploadObject: { findFirst: jest.fn(async () => ({ id: 'file-1' })) },
    };
    service = new UserAccessService(prisma);
  });

  describe('scope of administered organizations', () => {
    it('is unlimited for super_administrator', () => {
      expect(service.administeredOrganizationIds(principal('s', ['super_administrator']))).toBeNull();
    });

    it('is the organizations where the caller is a medical or system administrator', () => {
      expect(
        service.administeredOrganizationIds(
          principal('m', ['medical_administrator', ORG_A], ['system_administrator', ORG_B], ['doctor', 'org-c']),
        ),
      ).toEqual([ORG_A, ORG_B]);
    });

    it('is refused for a caller who administers no users at all', () => {
      expect(() => service.administeredOrganizationIds(principal('d', ['doctor']))).toThrow();
    });
  });

  describe('reading another user', () => {
    it('allows a user to read their own account without any lookup', async () => {
      await expect(service.assertCanRead(principal('u1', ['doctor']), 'u1')).resolves.toBeUndefined();
      expect(prisma.userMembership.findMany).not.toHaveBeenCalled();
    });

    it('allows super_administrator without a membership lookup', async () => {
      await expect(
        service.assertCanRead(principal('s', ['super_administrator']), 'other'),
      ).resolves.toBeUndefined();
      expect(prisma.userMembership.findMany).not.toHaveBeenCalled();
    });

    it('allows an administrator for a user in a shared organization', async () => {
      await expect(
        service.assertCanRead(principal('m', ['medical_administrator']), 'u2'),
      ).resolves.toBeUndefined();
    });

    it('hides a user of another organization behind 404', async () => {
      targetMemberships = [{ organizationId: ORG_B, role: 'doctor' }];
      const error = await failure(service.assertCanRead(principal('m', ['medical_administrator']), 'u2'));
      expect(codeOf(error)).toBe('USER_NOT_FOUND');
      expect(error.getStatus()).toBe(404);
    });

    it('treats an account with no active membership as missing', async () => {
      targetMemberships = [];
      const error = await failure(service.assertCanRead(principal('m', ['system_administrator']), 'u2'));
      expect(codeOf(error)).toBe('USER_NOT_FOUND');
    });

    it('refuses a caller who is not an administrator', async () => {
      const error = await failure(service.assertCanRead(principal('d', ['doctor']), 'u2'));
      expect(error.getStatus()).toBe(403);
    });

    it('only counts organizations where the caller administers users', async () => {
      targetMemberships = [{ organizationId: ORG_B, role: 'doctor' }];
      const error = await failure(
        service.assertCanRead(principal('m', ['medical_administrator', ORG_A], ['doctor', ORG_B]), 'u2'),
      );
      expect(codeOf(error)).toBe('USER_NOT_FOUND');
    });
  });

  describe('editing another user', () => {
    it('lets an administrator edit a baseline account in a shared organization', async () => {
      await expect(
        service.assertCanEdit(principal('m', ['medical_administrator']), 'u2'),
      ).resolves.toBeUndefined();
    });

    it('lets an administrator edit a peer administrator of the same tier', async () => {
      targetMemberships = [{ organizationId: ORG_A, role: 'system_administrator' }];
      await expect(
        service.assertCanEdit(principal('m', ['medical_administrator']), 'u2'),
      ).resolves.toBeUndefined();
    });

    it('blocks editing a super_administrator account', async () => {
      targetMemberships = [
        { organizationId: ORG_A, role: 'doctor' },
        { organizationId: ORG_A, role: 'super_administrator' },
      ];
      const error = await failure(service.assertCanEdit(principal('m', ['medical_administrator']), 'u2'));
      expect(error.getStatus()).toBe(403);
    });

    it('still lets that administrator read the same account', async () => {
      targetMemberships = [{ organizationId: ORG_A, role: 'super_administrator' }];
      await expect(
        service.assertCanRead(principal('m', ['medical_administrator']), 'u2'),
      ).resolves.toBeUndefined();
    });

    it('lets a user edit their own account whatever their role', async () => {
      await expect(
        service.assertCanEdit(principal('u1', ['super_administrator']), 'u1'),
      ).resolves.toBeUndefined();
    });
  });

  describe('avatar uploads', () => {
    it('accepts a confirmed avatar owned by the account being edited', async () => {
      await expect(service.assertAvatarUpload('u2', 'file-1')).resolves.toBeUndefined();
      expect(prisma.uploadObject.findFirst).toHaveBeenCalledWith({
        where: { id: 'file-1', ownerId: 'u2', context: 'avatar', status: 'confirmed' },
      });
    });

    it('rejects a file that is not that account\'s confirmed avatar', async () => {
      prisma.uploadObject.findFirst.mockResolvedValue(null);
      const error = await failure(service.assertAvatarUpload('u2', 'file-of-someone-else'));
      expect(codeOf(error)).toBe('INVALID_AVATAR_UPLOAD');
    });
  });
});
