import { BreakGlassService } from './break-glass.service';
import { FeatureFlagsController } from './feature-flags.controller';
import { BreakGlassController } from './break-glass.controller';
import { PolicyEngineService } from '../../common/authorization/policy-engine.service';

jest.mock('argon2', () => ({}));

const principal = (role: string, organizationId = 'org-a') =>
  ({
    userId: 'u1',
    email: 'u@example.com',
    displayName: 'U',
    portal: 'admin',
    memberships: [{ organizationId, clinicLocationId: null, departmentId: null, role }],
  }) as any;

const engine = () =>
  new PolicyEngineService({
    rolePermission: {
      findMany: jest.fn(async () => [
        { role: 'system_administrator', permissionCode: 'feature_flag.toggle' },
        { role: 'system_administrator', permissionCode: 'audit.view' },
        { role: 'super_administrator', permissionCode: 'feature_flag.toggle' },
        { role: 'super_administrator', permissionCode: 'audit.view' },
      ]),
    },
  } as never);

describe('feature flag overrides are limited to the caller\'s organization', () => {
  const build = () => {
    const flags = { setOverride: jest.fn(async () => ({})), clearOverride: jest.fn(async () => undefined) };
    return { flags, controller: new FeatureFlagsController(flags as never, engine()) };
  };
  const req = { requestId: 'r', ip: 'i', header: () => 'ua' } as any;

  it("lets an organization's system administrator set its own override", async () => {
    const { flags, controller } = build();
    await controller.setOverride(principal('system_administrator'), 'k', 'org-a', { enabled: true } as any, req);
    expect(flags.setOverride).toHaveBeenCalled();
  });

  it("refuses another organization's override, set or clear", async () => {
    const { flags, controller } = build();
    await expect(
      controller.setOverride(principal('system_administrator'), 'k', 'org-b', { enabled: true } as any, req),
    ).rejects.toMatchObject({ status: 403 });
    await expect(controller.clearOverride(principal('system_administrator'), 'k', 'org-b', req)).rejects.toMatchObject({ status: 403 });
    expect(flags.setOverride).not.toHaveBeenCalled();
    expect(flags.clearOverride).not.toHaveBeenCalled();
  });

  it('does not tie super_administrator to one organization', async () => {
    const { flags, controller } = build();
    await controller.setOverride(principal('super_administrator'), 'k', 'org-z', { enabled: false } as any, req);
    expect(flags.setOverride).toHaveBeenCalled();
  });
});

describe('listing break-glass grants is limited to the caller\'s organizations', () => {
  it('asks the service only for the organizations where the caller holds audit.view', async () => {
    const service = { listAll: jest.fn(async () => []) };
    const controller = new BreakGlassController(service as never, engine());
    await controller.listAll(principal('system_administrator', 'org-a'));
    expect(service.listAll).toHaveBeenCalledWith(['org-a']);
    await controller.listAll(principal('super_administrator', 'org-a'));
    expect(service.listAll).toHaveBeenLastCalledWith(null);
  });

  it("filters grants by the patients of those organizations", async () => {
    const prisma: any = {
      patient: { findMany: jest.fn(async () => [{ id: 'p1' }, { id: 'p2' }]) },
      breakGlassGrant: { findMany: jest.fn(async () => []) },
    };
    await new BreakGlassService(prisma, {} as any, {} as any, {} as any).listAll(['org-a']);
    expect(prisma.patient.findMany).toHaveBeenCalledWith({ where: { organizationId: { in: ['org-a'] } }, select: { id: true } });
    expect(prisma.breakGlassGrant.findMany.mock.calls[0][0].where).toEqual({ patientId: { in: ['p1', 'p2'] } });
  });

  it('does not restrict when the caller is unrestricted', async () => {
    const prisma: any = { patient: { findMany: jest.fn() }, breakGlassGrant: { findMany: jest.fn(async () => []) } };
    await new BreakGlassService(prisma, {} as any, {} as any, {} as any).listAll(null);
    expect(prisma.patient.findMany).not.toHaveBeenCalled();
    expect(prisma.breakGlassGrant.findMany.mock.calls[0][0].where).toEqual({});
  });
});
