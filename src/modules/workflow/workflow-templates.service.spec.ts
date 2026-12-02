import { WorkflowTemplatesService } from './workflow-templates.service';

jest.mock('argon2', () => ({}));

const principalIn = (organizationId: string, role = 'doctor') =>
  ({
    userId: 'u1',
    email: 'u@example.com',
    displayName: 'U',
    portal: 'admin',
    memberships: [{ organizationId, clinicLocationId: null, departmentId: null, role }],
  }) as any;

describe('WorkflowTemplatesService read scope', () => {
  let repo: any;
  let service: WorkflowTemplatesService;

  beforeEach(() => {
    repo = {
      findById: jest.fn(async () => ({ id: 't1', organizationId: 'org-a' })),
      findVersionById: jest.fn(async () => ({
        id: 'v1',
        templateId: 't1',
        versionNumber: 1,
        status: 'draft',
        steps: [],
        nodePositions: null,
        terminalEdges: [],
        rowVersion: 1,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        publishedAt: null,
      })),
      listVersions: jest.fn(async () => []),
    };
    service = new WorkflowTemplatesService({} as any, repo, {} as any);
  });

  it("lists versions of a template in the caller's organization", async () => {
    await expect(service.listVersions(principalIn('org-a'), 't1')).resolves.toBeDefined();
  });

  it("hides another organization's template behind 404 when listing versions", async () => {
    await expect(service.listVersions(principalIn('org-b'), 't1')).rejects.toMatchObject({
      status: 404,
    });
    expect(repo.listVersions).not.toHaveBeenCalled();
  });

  it("hides another organization's version behind 404", async () => {
    await expect(service.getVersion(principalIn('org-b'), 'v1')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('lets super_administrator read any organization', async () => {
    await expect(
      service.getVersion(principalIn('org-b', 'super_administrator'), 'v1'),
    ).resolves.toBeDefined();
  });
});
