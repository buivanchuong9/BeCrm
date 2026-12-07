import { ForbiddenAppError } from '../../../core/errors/app-error';
import { LesionTrackingService } from '../lesion-tracking.service';
import { Lesion3dAiError } from '../reconstruction/lesion-3d-ai.client';
import {
  applyCardConfirmation,
  LesionMeasurementService,
  UNCONFIRMED_CARD_WARNING,
} from './lesion-measurement.service';

const principal = { userId: 'user-1', displayName: 'Người dùng', memberships: [] } as never;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const computed = {
  maskPngBase64: PNG.toString('base64'),
  maskWidth: 10,
  maskHeight: 10,
  quality: {},
  calibration: { status: 'VALID' },
  measurements: {
    version: 'lesion-measure/2.0.0',
    pixel: { area: 100 },
    physical: { areaCm2: 4 },
    uncertainty: { areaCm2: 0.1 },
    reliability: 'ESTIMATE',
    warnings: [],
  },
};
const dto = {
  sourceAssetId: 'asset-1',
  segmentationMethod: 'sam2-prompted' as const,
  maskEdited: false,
  cardSizeConfirmed: true,
};
const row = (overrides: Record<string, unknown> = {}) => ({
  id: 'm-1',
  observationId: 'obs-1',
  maskUploadId: 'upload-1',
  confirmedAt: null,
  createdAt: new Date('2026-01-01'),
  observation: { lesion: { patientId: 'patient-1', organizationId: 'org-1' } },
  ...overrides,
});

function setup(access: Record<string, boolean> = { self: true, doctorAssigned: false }) {
  const prisma = {
    lesionObservation: {
      findUnique: jest.fn().mockResolvedValue({
        status: 'SUBMITTED',
        lesion: { patientId: 'patient-1', organizationId: 'org-1' },
      }),
    },
    lesionImageAsset: {
      findFirst: jest.fn().mockResolvedValue({
        upload: { storageKey: 'photo-key', contentType: 'image/jpeg' },
      }),
    },
    lesionMeasurement: {
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(row()),
      findUniqueOrThrow: jest.fn().mockResolvedValue(row({ confirmedAt: new Date() })),
      create: jest.fn(({ data }) => Promise.resolve(row(data))),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    uploadObject: { create: jest.fn().mockResolvedValue({ id: 'upload-1' }) },
    $transaction: jest.fn(),
  };
  prisma.$transaction.mockImplementation((run: (tx: unknown) => unknown) => run(prisma));
  const storage = {
    readObjectBytes: jest.fn().mockResolvedValue(new Uint8Array([1])),
    putObject: jest.fn(),
    deleteObject: jest.fn().mockResolvedValue(undefined),
  };
  const audit = { write: jest.fn() };
  const featureFlags = { assertEnabled: jest.fn() };
  const tracking = {
    assertPatientAccess: jest.fn().mockResolvedValue(access),
    assertTimelineEnabled: jest.fn(),
    loadLesionAccess: jest
      .fn()
      .mockResolvedValue({ patientId: 'patient-1', organizationId: 'org-1' }),
  };
  const ai = { measure: jest.fn().mockResolvedValue(computed), segment: jest.fn() };
  const service = new LesionMeasurementService(
    prisma as never,
    storage as never,
    audit as never,
    featureFlags as never,
    tracking as never,
    ai as never,
  );
  return { service, prisma, storage, audit, tracking, ai, featureFlags };
}

describe('LesionMeasurementService', () => {
  it('keeps no millimetres unless the printed card size was checked', () => {
    const stripped = applyCardConfirmation(computed.measurements, false);
    expect(stripped).toMatchObject({
      physical: null,
      uncertainty: null,
      reliability: 'PIXEL_ONLY',
    });
    expect(stripped.warnings).toContain(UNCONFIRMED_CARD_WARNING);
    expect(applyCardConfirmation(computed.measurements, true)).toBe(computed.measurements);
  });

  it('measures on the server and stores a patient revision as unconfirmed', async () => {
    const { service, prisma, ai, audit } = setup();
    await service.create(principal, 'obs-1', dto, PNG, {});
    expect(ai.measure).toHaveBeenCalled();
    const { data } = prisma.lesionMeasurement.create.mock.calls[0][0];
    expect(data).toMatchObject({ revision: 1, createdByRole: 'PATIENT' });
    expect(data.confirmedAt).toBeUndefined();
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'lesion_measurement.created' }),
      expect.anything(),
    );
  });

  it("stores the assigned doctor's revision as confirmed", async () => {
    const { service, prisma } = setup({ self: false, doctorAssigned: true });
    await service.create(principal, 'obs-1', dto, PNG, {});
    expect(prisma.lesionMeasurement.create.mock.calls[0][0].data).toMatchObject({
      createdByRole: 'DOCTOR',
      confirmedById: 'user-1',
    });
  });

  it('numbers a correction as a new revision and ignores an identical resend', async () => {
    const { service, prisma } = setup();
    prisma.lesionMeasurement.findFirst.mockResolvedValue(
      row({ revision: 2, maskChecksum: 'other' }),
    );
    await service.create(principal, 'obs-1', dto, PNG, {});
    const { data } = prisma.lesionMeasurement.create.mock.calls[0][0];
    expect(data.revision).toBe(3);

    prisma.lesionMeasurement.findFirst.mockResolvedValue(row(data));
    prisma.lesionMeasurement.create.mockClear();
    await service.create(principal, 'obs-1', dto, PNG, {});
    expect(prisma.lesionMeasurement.create).not.toHaveBeenCalled();
  });

  it('never reads the photo for someone without access', async () => {
    const { service, tracking, storage, ai } = setup();
    tracking.assertPatientAccess.mockRejectedValue(
      new ForbiddenAppError('LESION_ACCESS_DENIED', 'Từ chối.'),
    );
    await expect(service.create(principal, 'obs-1', dto, PNG, {})).rejects.toMatchObject({
      code: 'LESION_ACCESS_DENIED',
    });
    await expect(service.preview(principal, 'obs-1', dto, PNG)).rejects.toBeDefined();
    await expect(service.openMask(principal, 'm-1')).rejects.toBeDefined();
    await expect(service.series(principal, 'lesion-1')).rejects.toBeDefined();
    expect(storage.readObjectBytes).not.toHaveBeenCalled();
    expect(ai.measure).not.toHaveBeenCalled();
  });

  it('rejects a mask that is not a PNG and a photo from another visit', async () => {
    const { service, prisma } = setup();
    await expect(
      service.create(principal, 'obs-1', dto, Buffer.from('nope'), {}),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    prisma.lesionImageAsset.findFirst.mockResolvedValue(null);
    await expect(service.preview(principal, 'obs-1', dto, PNG)).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
    });
  });

  it('refuses a rejected visit and passes on why the AI refused an image', async () => {
    const { service, prisma, ai, storage } = setup();
    ai.measure.mockRejectedValue(new Lesion3dAiError('Ảnh quá mờ.', true));
    await expect(service.create(principal, 'obs-1', dto, PNG, {})).rejects.toMatchObject({
      code: 'LESION_IMAGE_REJECTED',
      message: 'Ảnh quá mờ.',
    });
    expect(storage.putObject).not.toHaveBeenCalled();
    prisma.lesionObservation.findUnique.mockResolvedValue({
      status: 'REJECTED',
      lesion: { patientId: 'patient-1', organizationId: 'org-1' },
    });
    await expect(service.create(principal, 'obs-1', dto, PNG, {})).rejects.toMatchObject({
      code: 'MEASUREMENT_OBSERVATION_REJECTED',
    });
  });

  it('confirms once, with doctor-only access', async () => {
    const { service, prisma, tracking } = setup({ self: false, doctorAssigned: true });
    await service.confirm(principal, 'm-1', {});
    expect(tracking.assertPatientAccess).toHaveBeenCalledWith(principal, 'patient-1', 'review');
    prisma.lesionMeasurement.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.confirm(principal, 'm-1', {})).rejects.toMatchObject({
      code: 'MEASUREMENT_ALREADY_CONFIRMED',
    });
  });
});

describe('deleting a lesion that is part of the medical record', () => {
  it.each([
    ['photos', 1, 0],
    ['only timeline history', 0, 1],
  ])('answers a business error for %s instead of hitting a trigger', async (_n, photos, events) => {
    const tracking = Object.create(LesionTrackingService.prototype);
    const transaction = jest.fn();
    Object.assign(tracking, {
      prisma: {
        lesionImageAsset: { count: jest.fn().mockResolvedValue(photos) },
        lesionTimelineEvent: { count: jest.fn().mockResolvedValue(events) },
        $transaction: transaction,
      },
      loadLesionAccess: jest
        .fn()
        .mockResolvedValue({ patientId: 'patient-1', organizationId: 'org-1' }),
      assertPatientAccess: jest.fn(),
      assertTimelineEnabled: jest.fn(),
    });
    await expect(tracking.deleteLesion(principal, 'lesion-1', {})).rejects.toMatchObject({
      code: 'LESION_HAS_CLINICAL_RECORDS',
    });
    expect(transaction).not.toHaveBeenCalled();
  });
});
