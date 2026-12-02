import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { ListNotificationsUseCase } from './use-cases/list-notifications.use-case';
import { NotificationVisibilityService } from './notification-visibility.service';

const principal = (userId: string, ...roles: Array<[string, string]>): AuthenticatedPrincipal => ({
  userId,
  email: `${userId}@example.com`,
  displayName: userId,
  portal: roles.some(([role]) => role === 'patient') ? 'user' : 'admin',
  memberships: roles.map(([role, organizationId]) => ({
    organizationId,
    clinicLocationId: null,
    departmentId: null,
    role: role as never,
  })),
});

describe('notification visibility for administrators', () => {
  let repository: any;
  let visibility: NotificationVisibilityService;
  let list: ListNotificationsUseCase;

  beforeEach(() => {
    repository = {
      findUserIdsInOrganizations: jest.fn(async () => ['colleague', 'admin-a']),
      findMany: jest.fn(async () => []),
    };
    visibility = new NotificationVisibilityService(repository);
    list = new ListNotificationsUseCase(repository, visibility);
  });

  const adminA = principal('admin-a', ['medical_administrator', 'org-a']);

  it("limits an administrator's 'all' listing to users of their own organizations", async () => {
    await list.execute(adminA, undefined, true);
    expect(repository.findUserIdsInOrganizations).toHaveBeenCalledWith(['org-a']);
    expect(repository.findMany).toHaveBeenCalledWith(['colleague', 'admin-a']);
  });

  it('does not restrict super_administrator', async () => {
    await list.execute(principal('s', ['super_administrator', 'org-a']), undefined, true);
    expect(repository.findUserIdsInOrganizations).not.toHaveBeenCalled();
    expect(repository.findMany).toHaveBeenCalledWith(undefined);
  });

  it("hides another organization's user behind 404 when listing by userId", async () => {
    await expect(list.execute(adminA, 'stranger', false)).rejects.toMatchObject({ status: 404 });
    expect(repository.findMany).not.toHaveBeenCalled();
  });

  it('lets an administrator list a user of their own organization', async () => {
    await list.execute(adminA, 'colleague', false);
    expect(repository.findMany).toHaveBeenCalledWith('colleague');
  });

  it("keeps a user's own listing free of any organization lookup", async () => {
    await list.execute(principal('p1', ['patient', 'org-a']), undefined, false);
    expect(repository.findUserIdsInOrganizations).not.toHaveBeenCalled();
    expect(repository.findMany).toHaveBeenCalledWith('p1');
  });

  it("gives a non-administrator who asks for everyone only their own notifications (unchanged)", async () => {
    await list.execute(principal('d', ['doctor', 'org-a']), undefined, true);
    expect(repository.findMany).toHaveBeenCalledWith('d');
    expect(repository.findUserIdsInOrganizations).not.toHaveBeenCalled();
  });

  it("refuses a non-administrator asking for someone else's notifications", async () => {
    await expect(
      list.execute(principal('d', ['doctor', 'org-a']), 'colleague', false),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('only counts organizations where the caller is an administrator', async () => {
    await visibility.visibleRecipientIds(
      principal('m', ['medical_administrator', 'org-a'], ['doctor', 'org-b']),
    );
    expect(repository.findUserIdsInOrganizations).toHaveBeenCalledWith(['org-a']);
  });
});
