import { ForbiddenAppError, NotFoundAppError } from '../../../core/errors/app-error';
import { Lesion3dAiError } from './lesion-3d-ai.client';
import { LesionReconstructionService } from './lesion-reconstruction.service';

const principal = { userId: 'user-1', displayName: 'Người dùng', memberships: [] } as never;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const GLB = Buffer.from('glTF-model').toString('base64');

function record(overrides: Record<string, unknown> = {}) {
  return {
    id: 'rec-1',
    observationId: 'obs-1',
    sourceAssetId: 'asset-1',
    maskUploadId: 'mask-upload',
    modelUploadId: null,
    status: 'COMPLETED',
    requestedById: 'user-1',
    attemptCount: 1,
    measurements: null,
    createdAt: new Date('2026-01-01'),
    observation: {
      capturedAt: new Date('2026-01-01'),
      lesionId: 'lesion-1',
      lesion: { patientId: 'patient-1', organizationId: 'org-1' },
    },
    ...overrides,
  };
}

function setup() {
  const prisma = {
    lesionReconstruction: {
      findUnique: jest.fn().mockResolvedValue(record()),
      findFirst: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn(),
      create: jest.fn(),
    },
    lesionObservation: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ lesion: { patientId: 'patient-1', organizationId: 'org-1' } }),
    },
    lesionImageAsset: {
      findFirst: jest.fn().mockResolvedValue({
        upload: { storageKey: 'photo-key', contentType: 'image/jpeg' },
      }),
    },
    uploadObject: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ storageKey: 'mask-key' }),
      create: jest.fn().mockResolvedValue({ id: 'model-upload' }),
    },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(prisma));
  const storage = {
    readObjectBytes: jest.fn().mockResolvedValue(new Uint8Array([1])),
    putObject: jest.fn(),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  };
  const tracking = {
    assertPatientAccess: jest.fn(),
    assertTimelineEnabled: jest.fn(),
    loadLesionAccess: jest
      .fn()
      .mockResolvedValue({ patientId: 'patient-1', organizationId: 'org-1' }),
  };
  const ai = { segment: jest.fn(), reconstruct: jest.fn() };
  const audit = { write: jest.fn() };
  const flags = { assertEnabled: jest.fn() };
  const service = new LesionReconstructionService(
    prisma as never,
    storage as never,
    audit as never,
    flags as never,
    tracking as never,
    ai as never,
  );
  return { service, prisma, storage, tracking, ai, flags };
}

const denied = new ForbiddenAppError('LESION_ACCESS_DENIED', 'Không có quyền.');

describe('LesionReconstructionService access control', () => {
  it.each(['model', 'mask', 'photo'] as const)(
    'refuses the %s file before reading storage',
    async (kind) => {
      const { service, tracking, storage } = setup();
      tracking.assertPatientAccess.mockRejectedValue(denied);
      await expect(service.openFile(principal, 'rec-1', kind)).rejects.toBe(denied);
      expect(storage.readObjectBytes).not.toHaveBeenCalled();
    },
  );

  it('refuses segmentation, creation and view state without write access', async () => {
    const { service, tracking, ai, storage, prisma } = setup();
    tracking.assertPatientAccess.mockRejectedValue(denied);
    await expect(service.segment(principal, 'obs-1', { sourceAssetId: 'a' })).rejects.toBe(denied);
    await expect(
      service.create(
        principal,
        'obs-1',
        { sourceAssetId: 'a', segmentationMethod: 'manual', maskEdited: true },
        PNG,
        {},
      ),
    ).rejects.toBe(denied);
    await expect(service.saveViewState(principal, 'rec-1', {} as never)).rejects.toBe(denied);
    expect(tracking.assertPatientAccess).toHaveBeenLastCalledWith(principal, 'patient-1', 'write');
    expect(ai.segment).not.toHaveBeenCalled();
    expect(storage.putObject).not.toHaveBeenCalled();
    expect(prisma.lesionReconstruction.update).not.toHaveBeenCalled();
  });

  it('returns not found for a deleted visit', async () => {
    const { service, prisma } = setup();
    prisma.lesionObservation.findUnique.mockResolvedValue(null);
    await expect(service.segment(principal, 'gone', { sourceAssetId: 'a' })).rejects.toBeInstanceOf(
      NotFoundAppError,
    );
  });

  it('rejects a photo from another visit and a mask that is not PNG', async () => {
    const { service, prisma, storage } = setup();
    const dto = { sourceAssetId: 'a', segmentationMethod: 'manual' as const, maskEdited: false };
    await expect(
      service.create(principal, 'obs-1', dto, Buffer.from('jpeg?'), {}),
    ).rejects.toMatchObject({ status: 400 });
    await expect(service.create(principal, 'obs-1', dto, undefined, {})).rejects.toMatchObject({
      status: 400,
    });
    prisma.lesionImageAsset.findFirst.mockResolvedValue(null);
    await expect(service.create(principal, 'obs-1', dto, PNG, {})).rejects.toMatchObject({
      status: 400,
    });
    expect(storage.putObject).not.toHaveBeenCalled();
  });

  it('refuses to compare records of another lesion, wrong order or unfinished jobs', async () => {
    const { service, prisma } = setup();
    const later = record({
      id: 'rec-2',
      observation: { ...record().observation, capturedAt: new Date('2026-02-01') },
    });
    const rows: Record<string, unknown> = { 'rec-1': record(), 'rec-2': later };
    prisma.lesionReconstruction.findUnique.mockImplementation(
      ({ where }: { where: { id: string } }) => Promise.resolve(rows[where.id]),
    );
    await expect(service.compare(principal, 'other', 'rec-1', 'rec-2')).rejects.toMatchObject({
      status: 400,
    });
    await expect(service.compare(principal, 'lesion-1', 'rec-2', 'rec-1')).rejects.toMatchObject({
      status: 400,
    });
    rows['rec-2'] = { ...later, status: 'PROCESSING' };
    await expect(service.compare(principal, 'lesion-1', 'rec-1', 'rec-2')).rejects.toMatchObject({
      status: 409,
    });
  });
});

describe('LesionReconstructionService jobs', () => {
  const finalState = (prisma: ReturnType<typeof setup>['prisma']) =>
    prisma.lesionReconstruction.updateMany.mock.calls.at(-1)[0].data;

  it('stores the model and marks the job completed', async () => {
    const { service, ai, storage, prisma } = setup();
    ai.reconstruct.mockResolvedValue({
      glbBase64: GLB,
      metadata: {},
      quality: {},
      calibration: {},
      measurements: {},
    });
    await service.process('rec-1');
    expect(storage.putObject.mock.calls[0][0]).toMatch(
      /^derived\/lesion-reconstruction\/rec-1\/model-/,
    );
    expect(prisma.lesionReconstruction.update.mock.calls[0][0].data.status).toBe('COMPLETED');
  });

  it('does nothing when another worker holds the job', async () => {
    const { service, ai, prisma } = setup();
    prisma.lesionReconstruction.updateMany.mockResolvedValue({ count: 0 });
    await service.process('rec-1');
    expect(ai.reconstruct).not.toHaveBeenCalled();
  });

  it('fails at once when the input is rejected', async () => {
    const { service, ai, prisma } = setup();
    ai.reconstruct.mockRejectedValue(new Lesion3dAiError('Ảnh quá mờ.', true));
    await service.process('rec-1');
    expect(finalState(prisma)).toMatchObject({ status: 'FAILED', failureReason: 'Ảnh quá mờ.' });
  });

  it('requeues a transient failure, then gives up after three attempts', async () => {
    const { service, ai, prisma } = setup();
    ai.reconstruct.mockRejectedValue(new Lesion3dAiError('Dịch vụ AI đang gặp lỗi.', false));
    await expect(service.process('rec-1')).resolves.toBe(false);
    expect(finalState(prisma).status).toBe('QUEUED');
    prisma.lesionReconstruction.findUnique.mockResolvedValue(record({ attemptCount: 3 }));
    await service.process('rec-1');
    expect(finalState(prisma).status).toBe('FAILED');
  });

  it('keeps internal error text away from the user', async () => {
    const { service, storage, prisma } = setup();
    storage.readObjectBytes.mockRejectedValue(new Error('ENOENT /app/storage/secret'));
    prisma.lesionReconstruction.findUnique.mockResolvedValue(record({ attemptCount: 3 }));
    await service.process('rec-1');
    expect(finalState(prisma).failureReason).not.toContain('/app');
  });
});
