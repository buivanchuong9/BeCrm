import { UsersRepository } from './users.repository';

describe('UsersRepository.list organization scoping', () => {
  const build = () => {
    const prisma: any = {
      user: { findMany: jest.fn(() => 'rows'), count: jest.fn(() => 'total') },
      $transaction: jest.fn(async () => [[], 0]),
    };
    return { prisma, repository: new UsersRepository(prisma) };
  };
  const whereOf = (prisma: any) => prisma.user.findMany.mock.calls[0][0].where;

  it('does not filter by organization unless asked to', async () => {
    const { prisma, repository } = build();
    await repository.list({ page: 1, limit: 10 });
    expect(whereOf(prisma)).toEqual({});
  });

  it('restricts to users with an active membership in the given organizations', async () => {
    const { prisma, repository } = build();
    await repository.list({ page: 1, limit: 10, organizationIds: ['org-a'] });
    expect(whereOf(prisma)).toEqual({
      memberships: { some: { status: 'active', organizationId: { in: ['org-a'] } } },
    });
  });

  it('requires one membership to satisfy organization and role together', async () => {
    const { prisma, repository } = build();
    await repository.list({ page: 1, limit: 10, organizationIds: ['org-a'], role: 'doctor' });
    expect(whereOf(prisma)).toEqual({
      memberships: { some: { status: 'active', organizationId: { in: ['org-a'] }, role: 'doctor' } },
    });
  });
});
