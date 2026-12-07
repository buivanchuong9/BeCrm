import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LesionReconstructionStatus, Prisma } from '@prisma/client';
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
import { Lesion3dAiClient, Lesion3dAiError } from './lesion-3d-ai.client';
import {
  CreateReconstructionRequest,
  SaveViewStateRequest,
  SegmentLesionRequest,
} from './lesion-reconstruction.dto';
import { compareMeasurements, StoredMeasurements } from './measurement-comparison';

export const PIPELINE_VERSION = 'lesion3d/1';
export const MAX_MASK_BYTES = 5 * 1024 * 1024;
const MAX_ATTEMPTS = 3;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const UPLOAD_CONTEXT = 'lesion-reconstruction';

const RECONSTRUCTION_INCLUDE = Prisma.validator<Prisma.LesionReconstructionInclude>()({
  observation: {
    select: {
      capturedAt: true,
      lesionId: true,
      lesion: { select: { patientId: true, organizationId: true } },
    },
  },
});

type ReconstructionRecord = Prisma.LesionReconstructionGetPayload<{
  include: typeof RECONSTRUCTION_INCLUDE;
}>;

export type ReconstructionFileKind = 'model' | 'mask' | 'photo';

export function mapReconstruction(row: ReconstructionRecord) {
  return {
    id: row.id,
    lesionId: row.observation.lesionId,
    observationId: row.observationId,
    capturedAt: row.observation.capturedAt.toISOString(),
    sourceAssetId: row.sourceAssetId,
    status: row.status,
    segmentationMethod: row.segmentationMethod,
    maskEdited: row.maskEdited,
    pipelineVersion: row.pipelineVersion,
    requestedBy: row.requestedByNameSnap,
    metadata: row.metadata,
    quality: row.quality,
    calibration: row.calibration,
    measurements: row.measurements,
    failureReason: row.failureReason,
    canRetry: row.status === LesionReconstructionStatus.FAILED,
    viewState: row.viewState,
    viewStateUpdatedAt: row.viewStateUpdatedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

@Injectable()
export class LesionReconstructionService {
  private readonly logger = new Logger(LesionReconstructionService.name);
  private draining = false;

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
    try {
      return { data: await this.ai.segment(photo, prompts) };
    } catch (error) {
      if (!(error instanceof Lesion3dAiError)) throw error;
      throw new AppError(
        error.rejected ? 'LESION_IMAGE_REJECTED' : 'LESION_AI_UNAVAILABLE',
        error.message,
        error.rejected ? 422 : 503,
      );
    }
  }

  async create(
    principal: AuthenticatedPrincipal,
    observationId: string,
    dto: CreateReconstructionRequest,
    mask: Buffer | undefined,
    context: RequestContext,
  ) {
    const access = await this.authorizeObservation(principal, observationId, 'write');
    await this.loadSource(observationId, dto.sourceAssetId, false);
    if (
      !mask ||
      mask.length > MAX_MASK_BYTES ||
      !mask.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
    ) {
      throw new ValidationAppError([
        { field: 'mask', code: 'INVALID_MASK', message: 'Cần mask định dạng PNG, tối đa 5 MB.' },
      ]);
    }

    const maskChecksum = createHash('sha256').update(mask).digest('hex');
    const identity = {
      sourceAssetId: dto.sourceAssetId,
      maskChecksum,
      pipelineVersion: PIPELINE_VERSION,
    };
    // The same photo and mask always give the same model, so a resend returns it.
    const existing = await this.findByIdentity(identity);
    if (existing) return { data: mapReconstruction(existing) };

    const id = randomUUID();
    const storageKey = `derived/lesion-reconstruction/${id}/mask.png`;
    await this.storage.putObject(storageKey, 'image/png', mask);
    try {
      await this.prisma.$transaction(async (tx) => {
        const upload = await tx.uploadObject.create({
          data: this.uploadData(principal.userId, storageKey, 'mask.png', 'image/png', mask),
        });
        await tx.lesionReconstruction.create({
          data: {
            id,
            observationId,
            patientId: access.patientId,
            ...identity,
            maskUploadId: upload.id,
            segmentationMethod: dto.segmentationMethod,
            maskEdited: dto.maskEdited,
            requestedById: principal.userId,
            requestedByNameSnap: principal.displayName,
          },
        });
        await this.audit.write(
          {
            actorId: principal.userId,
            actorNameSnapshot: principal.displayName,
            requestId: context.requestId ?? null,
            ip: context.ip ?? null,
            userAgent: context.userAgent ?? null,
            action: 'lesion_reconstruction.requested',
            resourceType: 'lesion_reconstruction',
            resourceId: id,
            patientId: access.patientId,
            organizationId: access.organizationId,
            result: 'success',
            sourceModule: 'lesion-tracking',
          },
          tx,
        );
      });
    } catch (error) {
      await this.storage.deleteObject(storageKey).catch(() => undefined);
      // A concurrent identical request won the unique constraint.
      const winner = await this.findByIdentity(identity);
      if (winner) return { data: mapReconstruction(winner) };
      throw error;
    }

    this.kick();
    return { data: mapReconstruction(await this.load(id)) };
  }

  async list(principal: AuthenticatedPrincipal, lesionId: string) {
    const lesion = await this.tracking.loadLesionAccess(lesionId);
    await this.authorize(principal, lesion.patientId, lesion.organizationId, 'read');
    const rows = await this.prisma.lesionReconstruction.findMany({
      where: { observation: { lesionId } },
      include: RECONSTRUCTION_INCLUDE,
      orderBy: [{ observation: { capturedAt: 'asc' } }, { createdAt: 'desc' }],
      take: 200,
    });
    return { data: { items: rows.map(mapReconstruction) } };
  }

  async get(principal: AuthenticatedPrincipal, id: string) {
    return { data: mapReconstruction(await this.authorizeRecord(principal, id, 'read')) };
  }

  async compare(
    principal: AuthenticatedPrincipal,
    lesionId: string,
    previousId: string,
    currentId: string,
  ) {
    const [previous, current] = await Promise.all([
      this.authorizeRecord(principal, previousId, 'read'),
      this.authorizeRecord(principal, currentId, 'read'),
    ]);
    if (previous.observation.lesionId !== lesionId || current.observation.lesionId !== lesionId) {
      throw new ValidationAppError([
        { field: 'currentId', code: 'RECONSTRUCTION_LESION_MISMATCH' },
      ]);
    }
    if (previous.observation.capturedAt >= current.observation.capturedAt) {
      throw new ValidationAppError([
        {
          field: 'previousId',
          code: 'INVALID_VISIT_ORDER',
          message: 'Lần khám trước phải sớm hơn lần khám sau.',
        },
      ]);
    }
    if (
      previous.status !== LesionReconstructionStatus.COMPLETED ||
      current.status !== LesionReconstructionStatus.COMPLETED
    ) {
      throw new ConflictAppError(
        'RECONSTRUCTION_NOT_READY',
        'Cả hai mô hình phải xử lý xong trước khi so sánh.',
      );
    }
    return {
      data: {
        previous: mapReconstruction(previous),
        current: mapReconstruction(current),
        measurements: compareMeasurements(
          previous.measurements as StoredMeasurements | null,
          current.measurements as StoredMeasurements | null,
        ),
      },
    };
  }

  async openFile(principal: AuthenticatedPrincipal, id: string, kind: ReconstructionFileKind) {
    const row = await this.authorizeRecord(principal, id, 'read');
    let uploadId: string | null = kind === 'model' ? row.modelUploadId : row.maskUploadId;
    if (kind === 'photo') {
      const source = await this.prisma.lesionImageAsset.findUnique({
        where: { id: row.sourceAssetId },
        select: { uploadObjectId: true },
      });
      uploadId = source?.uploadObjectId ?? null;
    }
    const upload = uploadId
      ? await this.prisma.uploadObject.findUnique({ where: { id: uploadId } })
      : null;
    if (!upload) {
      throw new NotFoundAppError('Tệp chưa sẵn sàng.', 'RECONSTRUCTION_FILE_NOT_FOUND');
    }
    return {
      contentType: upload.contentType,
      bytes: Buffer.from(await this.storage.readObjectBytes(upload.storageKey)),
    };
  }

  async retry(principal: AuthenticatedPrincipal, id: string) {
    await this.authorizeRecord(principal, id, 'write');
    const reset = await this.prisma.lesionReconstruction.updateMany({
      where: { id, status: LesionReconstructionStatus.FAILED },
      data: {
        status: LesionReconstructionStatus.QUEUED,
        attemptCount: 0,
        failureReason: null,
        completedAt: null,
      },
    });
    if (reset.count !== 1) {
      throw new ConflictAppError('RECONSTRUCTION_NOT_FAILED', 'Chỉ chạy lại được mô hình bị lỗi.');
    }
    this.kick();
    return { data: mapReconstruction(await this.load(id)) };
  }

  async saveViewState(principal: AuthenticatedPrincipal, id: string, dto: SaveViewStateRequest) {
    await this.authorizeRecord(principal, id, 'write');
    const { position, target, up, zoom, reliefWeight, showMask, wireframe } = dto;
    await this.prisma.lesionReconstruction.update({
      where: { id },
      data: {
        viewState: { position, target, up, zoom, reliefWeight, showMask, wireframe },
        viewStateUpdatedAt: new Date(),
      },
    });
    return { data: mapReconstruction(await this.load(id)) };
  }

  /** Jobs are rows, so a restarted or second API instance picks them up. */
  @Cron(CronExpression.EVERY_10_SECONDS)
  async drain(): Promise<void> {
    if (this.draining) return;
    this.draining = true;
    try {
      await this.recoverTimedOut();
      for (;;) {
        const next = await this.prisma.lesionReconstruction.findFirst({
          where: { status: LesionReconstructionStatus.QUEUED },
          orderBy: { updatedAt: 'asc' },
          select: { id: true },
        });
        if (!next || !(await this.process(next.id))) break;
      }
    } finally {
      this.draining = false;
    }
  }

  /** Runs one queued job. Returns false when the queue should pause. */
  async process(id: string): Promise<boolean> {
    const claimed = await this.prisma.lesionReconstruction.updateMany({
      where: { id, status: LesionReconstructionStatus.QUEUED },
      data: {
        status: LesionReconstructionStatus.PROCESSING,
        attemptCount: { increment: 1 },
        // Longer than the AI call itself, so a live job is never reclaimed.
        timeoutAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    if (claimed.count !== 1) return true;

    let modelKey: string | null = null;
    try {
      const row = await this.load(id);
      const photo = await this.loadSource(row.observationId, row.sourceAssetId);
      const maskUpload = await this.prisma.uploadObject.findUniqueOrThrow({
        where: { id: row.maskUploadId },
      });
      const mask = Buffer.from(await this.storage.readObjectBytes(maskUpload.storageKey));
      const result = await this.ai.reconstruct(photo, mask);
      const model = Buffer.from(result.glbBase64, 'base64');
      if (model.subarray(0, 4).toString('latin1') !== 'glTF') {
        throw new Lesion3dAiError('Dịch vụ AI trả về mô hình không hợp lệ.', false);
      }
      modelKey = `derived/lesion-reconstruction/${id}/model-${randomUUID()}.glb`;
      await this.storage.putObject(modelKey, 'model/gltf-binary', model);
      const storageKey = modelKey;
      await this.prisma.$transaction(async (tx) => {
        const upload = await tx.uploadObject.create({
          data: this.uploadData(
            row.requestedById,
            storageKey,
            'model.glb',
            'model/gltf-binary',
            model,
          ),
        });
        await tx.lesionReconstruction.update({
          where: { id },
          data: {
            status: LesionReconstructionStatus.COMPLETED,
            modelUploadId: upload.id,
            metadata: result.metadata as Prisma.InputJsonValue,
            quality: result.quality as Prisma.InputJsonValue,
            calibration: result.calibration as Prisma.InputJsonValue,
            measurements: result.measurements as Prisma.InputJsonValue,
            failureReason: null,
            timeoutAt: null,
            completedAt: new Date(),
          },
        });
      });
      return true;
    } catch (error) {
      if (modelKey) await this.storage.deleteObject(modelKey).catch(() => undefined);
      return this.recordFailure(id, error);
    }
  }

  private async recordFailure(id: string, error: unknown): Promise<boolean> {
    const known = error instanceof Lesion3dAiError;
    this.logger.warn(`Reconstruction ${id} failed: ${(error as Error).message}`);
    const row = await this.prisma.lesionReconstruction.findUnique({
      where: { id },
      select: { attemptCount: true },
    });
    // The lesion was deleted while the job ran.
    if (!row) return true;
    const final = (known && error.rejected) || row.attemptCount >= MAX_ATTEMPTS;
    await this.prisma.lesionReconstruction.updateMany({
      where: { id, status: LesionReconstructionStatus.PROCESSING },
      data: {
        status: final ? LesionReconstructionStatus.FAILED : LesionReconstructionStatus.QUEUED,
        failureReason: known ? error.message : 'Không dựng được mô hình. Vui lòng thử lại.',
        timeoutAt: null,
        completedAt: final ? new Date() : null,
      },
    });
    // After a transient failure wait for the next tick instead of hammering the service.
    return final;
  }

  private async recoverTimedOut(): Promise<void> {
    const where = {
      status: LesionReconstructionStatus.PROCESSING,
      timeoutAt: { lte: new Date() },
    };
    await this.prisma.lesionReconstruction.updateMany({
      where: { ...where, attemptCount: { gte: MAX_ATTEMPTS } },
      data: {
        status: LesionReconstructionStatus.FAILED,
        failureReason: 'Quá thời gian xử lý.',
        timeoutAt: null,
        completedAt: new Date(),
      },
    });
    await this.prisma.lesionReconstruction.updateMany({
      where,
      data: { status: LesionReconstructionStatus.QUEUED, timeoutAt: null },
    });
  }

  private kick(): void {
    void this.drain().catch((error: Error) =>
      this.logger.error(`Reconstruction queue failed: ${error.message}`),
    );
  }

  private uploadData(
    ownerId: string,
    storageKey: string,
    fileName: string,
    contentType: string,
    bytes: Buffer,
  ) {
    return {
      ownerId,
      fileName,
      contentType,
      context: UPLOAD_CONTEXT,
      storageKey,
      fileHash: createHash('sha256').update(bytes).digest('hex'),
      status: 'confirmed',
      expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60_000),
      confirmedAt: new Date(),
    };
  }

  private findByIdentity(identity: {
    sourceAssetId: string;
    maskChecksum: string;
    pipelineVersion: string;
  }) {
    return this.prisma.lesionReconstruction.findUnique({
      where: { sourceAssetId_maskChecksum_pipelineVersion: identity },
      include: RECONSTRUCTION_INCLUDE,
    });
  }

  private async load(id: string): Promise<ReconstructionRecord> {
    const row = await this.prisma.lesionReconstruction.findUnique({
      where: { id },
      include: RECONSTRUCTION_INCLUDE,
    });
    if (!row) {
      throw new NotFoundAppError('Không tìm thấy mô hình 3D.', 'RECONSTRUCTION_NOT_FOUND');
    }
    return row;
  }

  private async loadSource(observationId: string, assetId: string, withBytes = true) {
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
      bytes: withBytes
        ? Buffer.from(await this.storage.readObjectBytes(asset.upload.storageKey))
        : Buffer.alloc(0),
      mimeType: asset.upload.contentType,
    };
  }

  private async authorize(
    principal: AuthenticatedPrincipal,
    patientId: string,
    organizationId: string,
    mode: AccessMode,
  ) {
    await this.tracking.assertPatientAccess(principal, patientId, mode);
    await this.tracking.assertTimelineEnabled(organizationId);
    await this.featureFlags.assertEnabled(
      FEATURE_FLAGS.DERMA_TIMELINE_3D_RECONSTRUCTION,
      organizationId,
      'Tính năng mô hình 3D đang bị tắt cho tổ chức này.',
    );
  }

  private async authorizeObservation(
    principal: AuthenticatedPrincipal,
    observationId: string,
    mode: AccessMode,
  ) {
    const observation = await this.prisma.lesionObservation.findUnique({
      where: { id: observationId },
      select: { lesion: { select: { patientId: true, organizationId: true } } },
    });
    if (!observation) throw new NotFoundAppError('Không tìm thấy lần theo dõi tổn thương.');
    const { patientId, organizationId } = observation.lesion;
    await this.authorize(principal, patientId, organizationId, mode);
    return { patientId, organizationId };
  }

  private async authorizeRecord(principal: AuthenticatedPrincipal, id: string, mode: AccessMode) {
    const row = await this.load(id);
    const { patientId, organizationId } = row.observation.lesion;
    await this.authorize(principal, patientId, organizationId, mode);
    return row;
  }
}
