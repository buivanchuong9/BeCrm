import { OperationsService } from './operations.service';

const principal = {
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'patient@example.com',
  displayName: 'Patient',
  memberships: [
    {
      organizationId: '22222222-2222-4222-8222-222222222222',
      clinicLocationId: null,
      departmentId: null,
      role: 'patient',
    },
  ],
} as any;

describe('OperationsService direct uploads', () => {
  let prisma: any;
  let storage: any;
  let audit: any;
  let service: OperationsService;

  beforeEach(() => {
    prisma = {
      uploadObject: {
        create: jest.fn().mockImplementation(async ({ data }) => ({
          id: '33333333-3333-4333-8333-333333333333',
          ...data,
        })),
        findFirst: jest.fn(),
      },
    };
    storage = {
      putObject: jest.fn().mockResolvedValue(undefined),
      deleteObject: jest.fn().mockResolvedValue(undefined),
      verifyLocalDownload: jest.fn(),
      openLocalObject: jest.fn(),
    };
    audit = { write: jest.fn().mockResolvedValue(undefined) };
    service = new OperationsService(prisma, {} as any, {} as any, audit, storage);
  });

  it('stores a real avatar before recording a confirmed upload', async () => {
    const file = {
      originalname: 'avatar.png',
      mimetype: 'image/png',
      size: 8,
      buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    };

    const result = await service.directUpload(principal, 'avatar', file, {});

    expect(storage.putObject).toHaveBeenCalledWith(
      expect.stringMatching(`${principal.userId}/avatar/`),
      'image/png',
      file.buffer,
    );
    expect(prisma.uploadObject.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        ownerId: principal.userId,
        fileName: 'avatar.png',
        contentType: 'image/png',
        context: 'avatar',
        status: 'confirmed',
        fileHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    });
    expect(result.data).toEqual(
      expect.objectContaining({
        fileId: '33333333-3333-4333-8333-333333333333',
        size: 8,
      }),
    );
  });

  it('rejects unsupported avatar content before writing to disk', async () => {
    await expect(
      service.directUpload(
        principal,
        'avatar',
        {
          originalname: 'payload.pdf',
          mimetype: 'application/pdf',
          size: 4,
          buffer: Buffer.from('test'),
        },
        {},
      ),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });

    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it('rejects a disguised lesion image before protected storage is written', async () => {
    await expect(
      service.directUpload(
        principal,
        'lesion-image',
        {
          originalname: 'not-really-a-photo.png',
          mimetype: 'image/png',
          size: 8,
          buffer: Buffer.from('notimage'),
        },
        {},
      ),
    ).rejects.toMatchObject({ code: 'UPLOAD_SIGNATURE_MISMATCH' });

    expect(storage.putObject).not.toHaveBeenCalled();
    expect(prisma.uploadObject.create).not.toHaveBeenCalled();
  });
});

describe('OperationsService audit trail scope', () => {
  const adminIn = (organizationId: string, role = 'medical_administrator') =>
    ({
      userId: 'admin-1',
      email: 'admin@example.com',
      displayName: 'Admin',
      portal: 'admin',
      memberships: [{ organizationId, clinicLocationId: null, departmentId: null, role }],
    }) as any;

  let prisma: any;
  let service: OperationsService;
  const whereOf = () => prisma.auditEvent.findMany.mock.calls[0][0].where;

  beforeEach(() => {
    prisma = {
      auditEvent: { findMany: jest.fn(() => 'rows'), count: jest.fn(() => 'total') },
      $transaction: jest.fn(async () => [[], 0]),
    };
    service = new OperationsService(prisma, {} as any, {} as any, {} as any, {} as any);
  });

  it("limits an administrator to the audit events of their own organization", async () => {
    await service.auditEvents(adminIn('org-a'), {});
    expect(whereOf()).toMatchObject({ organizationId: { in: ['org-a'] } });
  });

  it('keeps the organization limit when a patient id is requested', async () => {
    await service.auditEvents(adminIn('org-a', 'system_administrator'), { patientId: 'p-other-org' });
    expect(whereOf()).toMatchObject({ organizationId: { in: ['org-a'] }, patientId: 'p-other-org' });
  });

  it('does not limit super_administrator', async () => {
    await service.auditEvents(adminIn('org-a', 'super_administrator'), {});
    expect(whereOf()).not.toHaveProperty('organizationId');
  });
});

describe('OperationsService client audit events', () => {
  const caller = {
    userId: 'staff-1',
    email: 's@example.com',
    displayName: 'S',
    portal: 'admin',
    memberships: [{ organizationId: 'org-a', clinicLocationId: null, departmentId: null, role: 'receptionist' }],
  } as any;
  let audit: any;
  let access: any;
  let encounters: any;
  let service: OperationsService;
  const event = (overrides: Record<string, unknown> = {}) => ({
    action: 'CLIENT_RUNTIME_ERROR',
    reason: 'boom',
    severity: 'info' as const,
    ...overrides,
  });

  beforeEach(() => {
    audit = { write: jest.fn(async () => ({ id: 'e1' })) };
    access = { loadVisible: jest.fn(async () => ({ id: 'p1' })) };
    encounters = { findVisibleById: jest.fn(async () => ({ id: 'enc1' })) };
    service = new OperationsService({} as any, access, encounters, audit, {} as any);
  });

  it('records a client event with an UPPER_SNAKE_CASE action', async () => {
    await service.clientEvent(caller, event(), {});
    expect(audit.write).toHaveBeenCalledWith(expect.objectContaining({ action: 'CLIENT_RUNTIME_ERROR' }));
  });

  it.each(['auth.login.success', 'patient.read', 'auth.logout', 'lowercase', 'WITH.DOT'])(
    'refuses %s so a client cannot forge a trusted server event',
    async (action) => {
      await expect(service.clientEvent(caller, event({ action }), {})).rejects.toMatchObject({ status: 400 });
      expect(audit.write).not.toHaveBeenCalled();
    },
  );

  it('refuses a patientId the caller cannot see', async () => {
    access.loadVisible.mockRejectedValue({ status: 404 });
    await expect(service.clientEvent(caller, event({ patientId: 'other' }), {})).rejects.toBeDefined();
    expect(audit.write).not.toHaveBeenCalled();
  });

  it('refuses an encounterId the caller cannot see', async () => {
    encounters.findVisibleById.mockResolvedValue(null);
    await expect(service.clientEvent(caller, event({ encounterId: 'other' }), {})).rejects.toMatchObject({ status: 404 });
    expect(audit.write).not.toHaveBeenCalled();
  });
});
