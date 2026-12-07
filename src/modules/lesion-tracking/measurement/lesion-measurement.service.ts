import { Injectable } from '@nestjs/common';
import { LesionMeasurement, LesionObservationStatus, Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { FEATURE_FLAGS } from '../../../common/authorization/feature-flags.catalog';
import { FeatureFlagsService } from '../../../common/authorization/feature-flags.service';
import { AuditService } from '../../../core/audit/audit.service';
import { PrismaService } from '../../../core/database/prisma.service';
import {
  AppError,
  ConflictAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { ObjectStorageService } from '../../../core/storage/object-storage.service';
import { AccessMode, LesionTrackingService, RequestContext } from '../lesion-tracking.service';
import {
  Lesion3dAiClient,
  Lesion3dAiError,
  MeasurementResult,
} from '../reconstruction/lesion-3d-ai.client';
import { SegmentLesionRequest } from '../reconstruction/lesion-reconstruction.dto';
import { CreateMeasurementRequest, PreviewMeasurementRequest } from './lesion-measurement.dto';
import { buildSeries, SeriesMeasurement, SERIES_NOTES } from './measurement-series';

export const MAX_MASK_BYTES = 5 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const UPLOAD_CONTEXT = 'lesion-measurement';
export const UNCONFIRMED_CARD_WARNING =
  'Chưa xác nhận ô đen trên thẻ in đúng 20 mm nên không quy đổi sang cm².';

export function mapMeasurement(row: LesionMeasurement) {
  return {
    id: row.id,
    observationId: row.observationId,
    sourceAssetId: row.sourceAssetId,
    revision: row.revision,
    segmentationMethod: row.segmentationMethod,
    maskEdited: row.maskEdited,
    cardSizeConfirmed: row.cardSizeConfirmed,
    algorithmVersion: row.algorithmVersion,
    calibration: row.calibration,
    quality: row.quality,
    measurements: row.measurements,
    createdBy: row.createdByNameSnap,
    createdByRole: row.createdByRole,
    confirmedBy: row.confirmedByNameSnap,
    confirmedAt: row.confirmedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Without a ruler-checked card the millimetres are not trustworthy, so they are not kept. */
export function applyCardConfirmation(
  measurements: MeasurementResult['measurements'],
  confirmed: boolean,
): MeasurementResult['measurements'] {
  if (confirmed || !measurements.physical) return measurements;
  return {
    ...measurements,
    physical: null,
    uncertainty: null,
    reliability: 'PIXEL_ONLY',
    warnings: [...measurements.warnings, UNCONFIRMED_CARD_WARNING],
  };
}

@Injectable()
export class LesionMeasurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorageService,
    private readonly audit: AuditService,
    private readonly featureFlags: FeatureFlagsService,
    private readonly tracking: LesionTrackingService,
    private readonly ai: Lesion3dAiClient,
  ) {}

  async segment(
    principal: AuthenticatedPrincipal,
    observationId: string,
    dto: SegmentLesionRequest,
  ) {
    await this.authorizeObservation(principal, observationId, 'write');
    const photo = await this.loadSource(observationId, dto.sourceAssetId);
    const prompts =
      dto.points?.length || dto.box ? { points: dto.points ?? [], box: dto.box ?? null } : null;
    return { data: await this.callAi(() => this.ai.segment(photo, prompts)) };
  }

  /** Computes the numbers for review; nothing is stored. */
  async preview(
    principal: AuthenticatedPrincipal,
    observationId: string,
    dto: PreviewMeasurementRequest,
    mask: Buffer | undefined,
  ) {
    await this.authorizeObservation(principal, observationId, 'write');
    const accepted = this.requireMask(mask);
    const photo = await this.loadSource(observationId, dto.sourceAssetId);
    const result = await this.callAi(() => this.ai.measure(photo, accepted));
    return {
      data: {
        calibration: result.calibration,
        quality: result.quality,
        measurements: result.measurements,
      },
    };
  }

  /** The server measures again; numbers sent by a client are never stored. */
  async create(
    principal: AuthenticatedPrincipal,
    observationId: string,
    dto: CreateMeasurementRequest,
    mask: Buffer | undefined,
    context: RequestContext,
  ) {
    const access = await this.authorizeObservation(principal, observationId, 'write');
    const accepted = this.requireMask(mask);
    const photo = await this.loadSource(observationId, dto.sourceAssetId);
    const result = await this.callAi(() => this.ai.measure(photo, accepted));
    const stored = Buffer.from(result.maskPngBase64, 'base64');
    const maskChecksum = createHash('sha256').update(stored).digest('hex');
    const role = access.doctorAssigned ? 'DOCTOR' : access.self ? 'PATIENT' : 'NURSE';

    const latest = await this.prisma.lesionMeasurement.findFirst({
      where: { observationId },
      orderBy: { revision: 'desc' },
    });
    // A resent request returns the revision it already made.
    if (
      latest &&
      latest.maskChecksum === maskChecksum &&
      latest.sourceAssetId === dto.sourceAssetId &&
      latest.cardSizeConfirmed === dto.cardSizeConfirmed &&
      latest.algorithmVersion === result.measurements.version &&
      latest.createdById === principal.userId
    ) {
      return { data: mapMeasurement(latest) };
    }

    const id = randomUUID();
    const storageKey = `derived/lesion-measurement/${id}/mask.png`;
    await this.storage.putObject(storageKey, 'image/png', stored);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const upload = await tx.uploadObject.create({
          data: {
            ownerId: principal.userId,
            fileName: 'mask.png',
            contentType: 'image/png',
            context: UPLOAD_CONTEXT,
            storageKey,
            fileHash: maskChecksum,
            status: 'confirmed',
            expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60_000),
            confirmedAt: new Date(),
          },
        });
        const created = await tx.lesionMeasurement.create({
          data: {
            id,
            observationId,
            patientId: access.patientId,
            sourceAssetId: dto.sourceAssetId,
            maskUploadId: upload.id,
            maskChecksum,
            revision: (latest?.revision ?? 0) + 1,
            segmentationMethod: dto.segmentationMethod,
            maskEdited: dto.maskEdited,
            cardSizeConfirmed: dto.cardSizeConfirmed,
            algorithmVersion: result.measurements.version,
            calibration: result.calibration as Prisma.InputJsonValue,
            quality: result.quality as Prisma.InputJsonValue,
            measurements: applyCardConfirmation(
              result.measurements,
              dto.cardSizeConfirmed,
            ) as unknown as Prisma.InputJsonValue,
            createdById: principal.userId,
            createdByNameSnap: principal.displayName,
            createdByRole: role,
            // The assigned doctor accepting a mask is itself the clinical review.
            ...(access.doctorAssigned
              ? {
                  confirmedById: principal.userId,
                  confirmedByNameSnap: principal.displayName,
                  confirmedAt: new Date(),
                }
              : {}),
          },
        });
        await this.writeAudit(principal, context, 'lesion_measurement.created', id, access, tx);
        return created;
      });
      return { data: mapMeasurement(row) };
    } catch (error) {
      await this.storage.deleteObject(storageKey).catch(() => undefined);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictAppError(
          'MEASUREMENT_REVISION_CONFLICT',
          'Lần khám này vừa có số đo mới, hãy tải lại.',
        );
      }
      throw error;
    }
  }

  async series(
    principal: AuthenticatedPrincipal,
    lesionId: string,
    baselineObservationId?: string,
  ) {
    const lesion = await this.tracking.loadLesionAccess(lesionId);
    await this.authorize(principal, lesion.patientId, lesion.organizationId, 'read');
    const observations = await this.prisma.lesionObservation.findMany({
      where: { lesionId, status: { not: LesionObservationStatus.REJECTED } },
      orderBy: { capturedAt: 'asc' },
      take: 200,
      select: {
        id: true,
        capturedAt: true,
        measurements: { orderBy: { revision: 'desc' } },
      },
    });
    const series = buildSeries(
      observations.map((observation) => ({
        observationId: observation.id,
        capturedAt: observation.capturedAt,
        revisions: observation.measurements as unknown as (LesionMeasurement & SeriesMeasurement)[],
      })),
      baselineObservationId,
    );
    return {
      data: {
        baselineObservationId: series.baselineObservationId,
        notes: SERIES_NOTES,
        visits: series.visits.map((visit) => ({
          observationId: visit.observationId,
          capturedAt: visit.capturedAt.toISOString(),
          accepted: visit.accepted ? mapMeasurement(visit.accepted) : null,
          revisions: visit.revisions.map(mapMeasurement),
          comparison: visit.comparison,
        })),
      },
    };
  }

  async confirm(principal: AuthenticatedPrincipal, id: string, context: RequestContext) {
    const row = await this.authorizeMeasurement(principal, id, 'review');
    const { patientId, organizationId } = row.observation.lesion;
    await this.featureFlags.assertEnabled(
      FEATURE_FLAGS.DERMA_TIMELINE_CLINICIAN_REVIEW,
      organizationId,
      'Tính năng bác sĩ xác nhận đang bị tắt cho tổ chức này.',
    );
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.lesionMeasurement.updateMany({
        where: { id, confirmedAt: null },
        data: {
          confirmedById: principal.userId,
          confirmedByNameSnap: principal.displayName,
          confirmedAt: new Date(),
        },
      });
      if (updated.count !== 1) {
        throw new ConflictAppError(
          'MEASUREMENT_ALREADY_CONFIRMED',
          'Số đo này đã được bác sĩ xác nhận.',
        );
      }
      await this.writeAudit(
        principal,
        context,
        'lesion_measurement.confirmed',
        id,
        { patientId, organizationId },
        tx,
      );
    });
    return {
      data: mapMeasurement(
        await this.prisma.lesionMeasurement.findUniqueOrThrow({ where: { id } }),
      ),
    };
  }

  async openMask(principal: AuthenticatedPrincipal, id: string) {
    const row = await this.authorizeMeasurement(principal, id, 'read');
    const upload = await this.prisma.uploadObject.findUniqueOrThrow({
      where: { id: row.maskUploadId },
    });
    return {
      contentType: upload.contentType,
      bytes: Buffer.from(await this.storage.readObjectBytes(upload.storageKey)),
    };
  }

  private requireMask(mask: Buffer | undefined): Buffer {
    if (
      !mask ||
      mask.length > MAX_MASK_BYTES ||
      !mask.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
    ) {
      throw new ValidationAppError([
        { field: 'mask', code: 'INVALID_MASK', message: 'Cần mask định dạng PNG, tối đa 5 MB.' },
      ]);
    }
    return mask;
  }

  private async callAi<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (!(error instanceof Lesion3dAiError)) throw error;
      throw new AppError(
        error.rejected ? 'LESION_IMAGE_REJECTED' : 'LESION_AI_UNAVAILABLE',
        error.message,
        error.rejected ? 422 : 503,
      );
    }
  }

  private async loadSource(observationId: string, assetId: string) {
    const asset = await this.prisma.lesionImageAsset.findFirst({
      where: { id: assetId, observationId, type: 'ORIGINAL' },
      include: { upload: true },
    });
    if (!asset) {
      throw new ValidationAppError([
        {
          field: 'sourceAssetId',
          code: 'INVALID_SOURCE_PHOTO',
          message: 'Ảnh nguồn phải là ảnh gốc của chính lần khám này.',
        },
      ]);
    }
    return {
      bytes: Buffer.from(await this.storage.readObjectBytes(asset.upload.storageKey)),
      mimeType: asset.upload.contentType,
    };
  }

  private async authorize(
    principal: AuthenticatedPrincipal,
    patientId: string,
    organizationId: string,
    mode: AccessMode,
  ) {
    const access = await this.tracking.assertPatientAccess(principal, patientId, mode);
    await this.tracking.assertTimelineEnabled(organizationId);
    return access;
  }

  private async authorizeObservation(
    principal: AuthenticatedPrincipal,
    observationId: string,
    mode: AccessMode,
  ) {
    const observation = await this.prisma.lesionObservation.findUnique({
      where: { id: observationId },
      select: { status: true, lesion: { select: { patientId: true, organizationId: true } } },
    });
    if (!observation) throw new NotFoundAppError('Không tìm thấy lần theo dõi tổn thương.');
    const { patientId, organizationId } = observation.lesion;
    const access = await this.authorize(principal, patientId, organizationId, mode);
    if (observation.status === LesionObservationStatus.REJECTED) {
      throw new ConflictAppError(
        'MEASUREMENT_OBSERVATION_REJECTED',
        'Lần khám đã bị từ chối nên không đo được.',
      );
    }
    return { patientId, organizationId, self: access.self, doctorAssigned: access.doctorAssigned };
  }

  private async authorizeMeasurement(
    principal: AuthenticatedPrincipal,
    id: string,
    mode: AccessMode,
  ) {
    const row = await this.prisma.lesionMeasurement.findUnique({
      where: { id },
      include: {
        observation: {
          select: { lesion: { select: { patientId: true, organizationId: true } } },
        },
      },
    });
    if (!row) {
      throw new NotFoundAppError('Không tìm thấy số đo tổn thương.', 'MEASUREMENT_NOT_FOUND');
    }
    const { patientId, organizationId } = row.observation.lesion;
    await this.authorize(principal, patientId, organizationId, mode);
    return row;
  }

  private writeAudit(
    principal: AuthenticatedPrincipal,
    context: RequestContext,
    action: string,
    resourceId: string,
    access: { patientId: string; organizationId: string },
    tx: Prisma.TransactionClient,
  ) {
    return this.audit.write(
      {
        actorId: principal.userId,
        actorNameSnapshot: principal.displayName,
        requestId: context.requestId ?? null,
        ip: context.ip ?? null,
        userAgent: context.userAgent ?? null,
        action,
        resourceType: 'lesion_measurement',
        resourceId,
        patientId: access.patientId,
        organizationId: access.organizationId,
        result: 'success',
        sourceModule: 'lesion-tracking',
      },
      tx,
    );
  }
}
