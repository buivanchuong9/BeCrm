import { WorkflowRuntimeService } from './workflow-runtime.service';

jest.mock('argon2', () => ({}));

const doctorOfA = {
  userId: 'd1',
  email: 'd@example.com',
  displayName: 'D',
  portal: 'admin',
  memberships: [{ organizationId: 'org-a', clinicLocationId: null, departmentId: null, role: 'doctor' }],
} as any;

describe('WorkflowRuntimeService.activate template ownership', () => {
  const build = (templateOrg: string) => {
    const templates = {
      findById: jest.fn(async () => ({ id: 't1', organizationId: templateOrg, latestPublishedVersionId: 'v1' })),
      findVersionById: jest.fn(async () => ({ id: 'v1', steps: [] })),
    };
    const runtime = { findInstanceByEncounterId: jest.fn(async () => null), createInstance: jest.fn() };
    const encounters = { findVisibleById: jest.fn(async () => ({ id: 'e1', organizationId: 'org-a', patientId: 'p1' })) };
    const prisma = { clinicalPlan: { findUnique: jest.fn(async () => ({ id: 'plan' })) } };
    const config = { get: () => ({ fieldEncryptionKey: 'k' }) };
    const service = new WorkflowRuntimeService(
      prisma as never, templates as never, runtime as never, encounters as never, {} as never, {} as never, {} as never, config as never,
    );
    return { service, templates, runtime };
  };

  it("does not instantiate another organization's template into the encounter", async () => {
    const { service, templates, runtime } = build('org-b');
    await expect(service.activate(doctorOfA, 'e1', 't1', {})).rejects.toMatchObject({ status: 404 });
    expect(templates.findVersionById).not.toHaveBeenCalled();
    expect(runtime.createInstance).not.toHaveBeenCalled();
  });
});
