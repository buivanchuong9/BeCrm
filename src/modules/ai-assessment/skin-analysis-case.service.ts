import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { AppConfiguration } from '../../core/configuration/configuration';
import { PrismaService } from '../../core/database/prisma.service';
import { withWriteConflictRetry } from '../../core/database/write-conflict-retry';
import {
  AppError,
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { PatientsRepository } from '../patients/patients.repository';
import { EncountersRepository } from '../encounters/encounters.repository';
import { isSuperAdministrator, viewOrgWideOrganizationIds } from '../patients/patient-access';
import { AnalyzeSkinCaseRequest } from './dto/analyze-skin-case.dto';
import { SkinAnalysisCaseResponseDto } from './dto/responses/skin-analysis-case-response.dto';
import { RequestContext } from './ai-assessment.service';
import { ReviewSkinCaseRequest } from './dto/review-skin-case.dto';
import { AiEntitlementsService } from '../ai-entitlements/ai-entitlements.service';
import { DOMAIN_EVENTS, DomainEventsService } from '../../core/domain-events/domain-events.service';

export type SkinImageRole = 'overview' | 'closeup' | 'alternate';
export interface SkinCaseFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
}
export type SkinCaseFiles = Partial<Record<SkinImageRole, SkinCaseFile[]>>;

export interface RunCaseAnalysisParams {
  /** Null for a self-service case, which must then carry `ownerUserId`. */
  patientId: string | null;
  organizationId: string | null;
  /** Owner of a self-service case. Never set for a clinical case. */
  ownerUserId?: string;
  /** Patient whose AI allowance is charged; null charges the owner account. */
  quotaPatientId?: string | null;
  actorId: string;
  encounterId?: string | null;
  files: SkinCaseFiles;
  bodyRegion: string;
  durationDays?: number;
  symptoms: string[];
  note?: string;
  context: RequestContext;
}

@Injectable()
export class SkinAnalysisCaseService {
  constructor(
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly patients: PatientsRepository,
    private readonly encounters: EncountersRepository,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
    private readonly entitlements: AiEntitlementsService,
    private readonly events: DomainEventsService,
  ) {}

  async analyze(
    principal: AuthenticatedPrincipal,
    files: SkinCaseFiles,
    dto: AnalyzeSkinCaseRequest,
    context: RequestContext,
  ): Promise<{ data: SkinAnalysisCaseResponseDto }> {
    const closeup = files.closeup?.[0];
    if (!closeup) {
      throw new ValidationAppError([
        { field: 'closeup', code: 'VALIDATION_ERROR', message: 'Cần có ảnh chụp cận cảnh.' },
      ]);
    }

    const symptoms = this.parseSymptoms(dto.symptoms);
    const patient = await this.patients.findVisibleById(principal, dto.patientId);
    if (!patient) {
      throw new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND');
    }
    const encounter = dto.encounterId
      ? await this.encounters.findVisibleById(principal, dto.encounterId)
      : null;
    if (dto.encounterId && !encounter) {
      throw new NotFoundAppError('Không tìm thấy lượt khám.', 'ENCOUNTER_NOT_FOUND');
    }
    if (encounter && encounter.patientId !== patient.id) {
      throw new ValidationAppError([
        {
          field: 'encounterId',
          code: 'VALIDATION_ERROR',
          message: 'Lượt khám phải thuộc bệnh nhân đã chọn.',
        },
      ]);
    }

    const result = await this.runCaseAnalysis({
      patientId: patient.id,
      organizationId: patient.organizationId,
      actorId: principal.userId,
      encounterId: encounter?.id ?? null,
      files,
      bodyRegion: dto.bodyRegion,
      durationDays: dto.durationDays,
      symptoms,
      note: dto.note,
      context,
    });

    // Every screening submission becomes its own tracked lesion with this
    // photo as the baseline observation, so the recovery/comparison screen
    // only ever needs a follow-up photo — never a second "baseline" upload
    // (see ScreeningLesionAutotrackListener in lesion-tracking, which
    // actually does the work). Emitted rather than called directly: this
    // module must not import lesion-tracking, which would close a cycle
    // back through it (see DomainEventsService's doc comment). A listener
    // failure is this event's problem, not this request's — it must never
    // turn an otherwise-successful screening response into an error.
    this.events.emit(DOMAIN_EVENTS.SKIN_ANALYSIS_CASE_CREATED, {
      principal,
      patientId: patient.id,
      organizationId: patient.organizationId,
      bodyRegion: dto.bodyRegion,
      symptoms,
      caseId: result.data.caseId,
      closeup: {
        buffer: closeup.buffer,
        mimetype: closeup.mimetype,
        originalname: closeup.originalname,
      },
      context,
    });

    return result;
  }

  /**
   * The AI-call/persistence/entitlement core of analyze(), split out so
   * trusted internal callers that have already authorized patient/encounter
   * access themselves (e.g. the lesion-tracking comparison pipeline) can run
   * a real case analysis without re-deriving an AuthenticatedPrincipal for a
   * background job. Never call this directly from a controller — it skips
   * patients.findVisibleById.
   */
  async runCaseAnalysis(
    params: RunCaseAnalysisParams,
  ): Promise<{ data: SkinAnalysisCaseResponseDto }> {
    const {
      patientId,
      organizationId,
      actorId,
      encounterId,
      files,
      bodyRegion,
      durationDays,
      symptoms,
      note,
      context,
      ownerUserId,
    } = params;
    const quotaPatientId = params.quotaPatientId !== undefined ? params.quotaPatientId : patientId;
    const ai = this.config.get('ai', { infer: true });
    const form = new FormData();
    for (const role of ['overview', 'closeup', 'alternate'] as const) {
      const file = files[role]?.[0];
      if (file) {
        form.append(role, new Blob([file.buffer], { type: file.mimetype }), file.originalname);
      }
    }
    form.append('bodyRegion', bodyRegion);
    if (durationDays !== undefined) {
      form.append('durationDays', String(durationDays));
    }
    form.append('symptoms', JSON.stringify(symptoms));
    if (note?.trim()) {
      form.append('note', note.trim());
    }

    const reservation = await (quotaPatientId
      ? this.entitlements.reserve(quotaPatientId, actorId, context.requestId)
      : this.entitlements.reserveForAccount(actorId, context.requestId)
    ).catch(async (error: unknown) => {
      if (error instanceof AppError && error.code === 'AI_QUOTA_EXHAUSTED') {
        // Who, when and the outcome only: nothing about the images or the complaint.
        await this.audit
          .write({
            actorId,
            action: 'ai.skin_analysis_case.quota_denied',
            resourceType: 'user',
            resourceId: actorId,
            patientId,
            organizationId,
            requestId: context.requestId ?? null,
            ip: context.ip ?? null,
            userAgent: context.userAgent ?? null,
            result: 'denied',
            sourceModule: 'ai-assessment',
            afterRedacted: { selfService: Boolean(ownerUserId), reason: 'quota_exhausted' },
          })
          .catch(() => undefined);
      }
      throw error;
    });
    const releaseUsage = (reason: string) =>
      this.entitlements.release(reservation.id, reason).catch(() => undefined);
    // Set once the AI service has answered correctly, so that a later failure is
    // reported as a storage/accounting problem and never as an AI failure.
    let aiSucceeded = false;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), ai.timeoutMs);
    try {
      const response = await fetch(`${ai.serviceUrl}/v1/analyze-case`, {
        method: 'POST',
        headers: {
          ...(ai.apiKey ? { 'X-AI-API-Key': ai.apiKey } : {}),
          ...(context.requestId ? { 'X-Request-Id': context.requestId } : {}),
        },
        body: form,
        signal: controller.signal,
      });
      const declaredLength = Number(response.headers.get('content-length') ?? 0);
      if (declaredLength > ai.maxResponseBytes) {
        throw new AppError(
          'AI_RESPONSE_TOO_LARGE',
          'Kết quả từ dịch vụ AI vượt quá giới hạn cho phép.',
          HttpStatus.BAD_GATEWAY,
        );
      }
      const rawBody = await response.text();
      if (Buffer.byteLength(rawBody) > ai.maxResponseBytes) {
        throw new AppError(
          'AI_RESPONSE_TOO_LARGE',
          'Kết quả từ dịch vụ AI vượt quá giới hạn cho phép.',
          HttpStatus.BAD_GATEWAY,
        );
      }
      const body = this.parseResponse(rawBody);
      if (!response.ok) {
        const detail =
          body && 'detail' in body && typeof body.detail === 'string'
            ? body.detail
            : 'AI case analysis failed.';
        const clientError = [400, 413, 415, 422].includes(response.status);
        throw new AppError(
          clientError ? 'AI_IMAGE_REJECTED' : 'AI_SERVICE_UNAVAILABLE',
          detail,
          clientError ? HttpStatus.BAD_REQUEST : HttpStatus.SERVICE_UNAVAILABLE,
        );
      }

      const result = body as unknown as SkinAnalysisCaseResponseDto;
      const artifacts = result.images.flatMap((image) => {
        const rows: Array<{
          role: string;
          kind: string;
          mimeType: string;
          width: number;
          height: number;
          content: Buffer;
        }> = [];
        if (image.original?.dataUrl) {
          rows.push({
            role: image.role,
            kind: 'review_original',
            mimeType: image.original.mimeType,
            width: image.original.width,
            height: image.original.height,
            content: this.decodeReviewArtifact(image.original.dataUrl, 'image/jpeg'),
          });
        }
        if (image.heatmap?.dataUrl) {
          rows.push({
            role: image.role,
            kind: 'heatmap',
            mimeType: image.heatmap.mimeType,
            width: image.heatmap.width,
            height: image.heatmap.height,
            content: this.decodeReviewArtifact(image.heatmap.dataUrl, 'image/png'),
          });
        }
        return rows;
      });
      const totalArtifactBytes = artifacts.reduce((total, item) => total + item.content.length, 0);
      if (totalArtifactBytes > 5 * 1024 * 1024) {
        throw new AppError(
          'AI_RESPONSE_TOO_LARGE',
          'Dữ liệu minh họa kết quả AI vượt quá giới hạn cho phép.',
          HttpStatus.BAD_GATEWAY,
        );
      }

      aiSucceeded = true;
      await withWriteConflictRetry(() => this.prisma.$transaction(async (tx) => {
        await tx.aISkinAnalysisCase.create({
          data: {
            id: result.caseId,
            patientId,
            encounterId: encounterId ?? null,
            actorId,
            ownerUserId: ownerUserId ?? null,
            organizationId,
            status: result.status,
            bodyRegion,
            durationDays: durationDays ?? null,
            symptomSnapshot: symptoms,
            imageMetadata: result.images.map((image) => ({
              role: image.role,
              width: image.width,
              height: image.height,
              quality: image.quality,
              predictions: image.predictions,
              heatmap: image.heatmap
                ? {
                    method: image.heatmap.method,
                    targetClassIndex: image.heatmap.targetClassIndex,
                    allZero: image.heatmap.allZero,
                    attention: image.heatmap.attention,
                  }
                : null,
            })) as unknown as Prisma.InputJsonValue,
            aggregateOutput: result.aggregate as unknown as Prisma.InputJsonValue,
            triageOutput: result.triage as unknown as Prisma.InputJsonValue,
            model: result.model,
            modelVersion: result.modelVersion,
            labelsVersion: result.labelsVersion,
            preprocessingVersion: result.preprocessingVersion,
            labelsConfigured: result.labelsConfigured,
            generatedAt: new Date(result.generatedAt),
          },
        });
        if (artifacts.length) {
          await tx.aISkinAnalysisArtifact.createMany({
            data: artifacts.map((artifact) => ({ caseId: result.caseId, ...artifact })),
          });
        }
        await this.entitlements.completeInTransaction(
          tx,
          reservation.id,
          result.caseId,
          new Date(),
        );
        await this.audit.write(
          {
            actorId,
            action: 'ai.skin_analysis_case.generated',
            resourceType: 'ai_skin_analysis_case',
            resourceId: result.caseId,
            patientId,
            organizationId,
            requestId: context.requestId ?? null,
            ip: context.ip ?? null,
            userAgent: context.userAgent ?? null,
            result: 'success',
            sourceModule: 'ai-assessment',
            // A self-service audit entry records only that an analysis ran, never findings.
            afterRedacted: (ownerUserId
              ? { selfService: true, modelVersion: result.modelVersion }
              : {
                  status: result.status,
                  imageRoles: result.images.map((image) => image.role),
                  modelVersion: result.modelVersion,
                  labelsVersion: result.labelsVersion,
                  labelsConfigured: result.labelsConfigured,
                  abstainReasons: result.aggregate.abstainReasons,
                }) as Prisma.InputJsonValue,
          },
          tx,
        );
      }));
      return { data: result };
    } catch (error) {
      await releaseUsage(
        error instanceof AppError
          ? error.code
          : aiSucceeded
            ? 'result_save_failed'
            : 'ai_analysis_failed',
      );
      await this.audit
        .write({
          actorId,
          action: 'ai.skin_analysis_case.failed',
          resourceType: 'ai_skin_analysis_case',
          resourceId: reservation.id,
          patientId,
          organizationId,
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          result: 'error',
          sourceModule: 'ai-assessment',
          afterRedacted: {
            selfService: Boolean(ownerUserId),
            stage: aiSucceeded ? 'save' : 'ai_call',
          },
        })
        .catch(() => undefined);
      if (error instanceof AppError) throw error;
      if (aiSucceeded) {
        throw new AppError(
          'AI_RESULT_SAVE_FAILED',
          'Đã phân tích nhưng chưa lưu được kết quả. Lượt dùng không bị tính. Vui lòng thử lại.',
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
      const timedOut = error instanceof Error && error.name === 'AbortError';
      throw new AppError(
        timedOut ? 'AI_SERVICE_TIMEOUT' : 'AI_SERVICE_UNAVAILABLE',
        timedOut
          ? 'Phân tích ca bệnh bằng AI vượt quá thời gian cho phép. Vui lòng thử lại sau.'
          : 'Dịch vụ phân tích AI tạm thời không khả dụng. Vui lòng thử lại sau.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    } finally {
      clearTimeout(timeout);
    }
  }

  async list(
    principal: AuthenticatedPrincipal,
    filters: { patientId?: string; encounterId?: string },
  ) {
    if (filters.patientId && !(await this.patients.findVisibleById(principal, filters.patientId))) {
      throw new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND');
    }
    if (
      filters.encounterId &&
      !(await this.encounters.findVisibleById(principal, filters.encounterId))
    ) {
      throw new NotFoundAppError('Không tìm thấy lượt khám.', 'ENCOUNTER_NOT_FOUND');
    }

    const orgWideIds = viewOrgWideOrganizationIds(principal);
    const patientVisibility: Prisma.PatientWhereInput = isSuperAdministrator(principal)
      ? {}
      : {
          OR: [
            { userId: principal.userId },
            { primaryDoctorId: principal.userId },
            {
              careTeam: {
                some: {
                  userId: principal.userId,
                  OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
                },
              },
            },
            ...(orgWideIds.length ? [{ organizationId: { in: orgWideIds } }] : []),
          ],
        };
    const rows = await this.prisma.aISkinAnalysisCase.findMany({
      where: {
        patientId: { not: null },
        ...(filters.patientId ? { patientId: filters.patientId } : {}),
        ...(filters.encounterId ? { encounterId: filters.encounterId } : {}),
        patient: { is: patientVisibility },
      },
      include: {
        patient: { select: { id: true, code: true, userId: true, name: true } },
      },
      orderBy: { generatedAt: 'desc' },
      take: 100,
    });
    return {
      data: rows.map((row) => ({
        caseId: row.id,
        encounterId: row.encounterId,
        patient: row.patient,
        status: row.status,
        bodyRegion: row.bodyRegion,
        generatedAt: row.generatedAt.toISOString(),
        triage: row.triageOutput,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        reviewerDecision: row.reviewerDecision,
        reviewerDiagnosis: row.reviewerDiagnosis,
      })),
    };
  }

  async detail(principal: AuthenticatedPrincipal, caseId: string) {
    const row = await this.prisma.aISkinAnalysisCase.findUnique({
      where: { id: caseId },
      include: {
        patient: { select: { id: true, code: true, userId: true, name: true } },
        artifacts: true,
      },
    });
    if (
      !row ||
      !row.patientId ||
      !(await this.patients.findVisibleById(principal, row.patientId))
    ) {
      throw new NotFoundAppError('Không tìm thấy ca phân tích da.');
    }

    const metadata = Array.isArray(row.imageMetadata)
      ? (row.imageMetadata as Array<Record<string, unknown>>)
      : [];
    const images = metadata.map((image) => {
      const role = typeof image.role === 'string' ? image.role : '';
      const original = row.artifacts.find(
        (artifact) => artifact.role === role && artifact.kind === 'review_original',
      );
      const heatmapArtifact = row.artifacts.find(
        (artifact) => artifact.role === role && artifact.kind === 'heatmap',
      );
      const heatmapMetadata =
        image.heatmap && typeof image.heatmap === 'object'
          ? (image.heatmap as Record<string, unknown>)
          : null;
      return {
        ...image,
        original: original
          ? {
              width: original.width,
              height: original.height,
              mimeType: original.mimeType,
              dataUrl: this.toDataUrl(original.mimeType, original.content),
            }
          : null,
        heatmap: heatmapArtifact
          ? {
              ...heatmapMetadata,
              width: heatmapArtifact.width,
              height: heatmapArtifact.height,
              mimeType: heatmapArtifact.mimeType,
              dataUrl: this.toDataUrl(heatmapArtifact.mimeType, heatmapArtifact.content),
            }
          : heatmapMetadata,
      };
    });

    return {
      data: {
        caseId: row.id,
        encounterId: row.encounterId,
        patient: row.patient,
        status: row.status,
        bodyRegion: row.bodyRegion,
        durationDays: row.durationDays,
        symptoms: row.symptomSnapshot,
        generatedAt: row.generatedAt.toISOString(),
        images,
        aggregate: row.aggregateOutput,
        triage: row.triageOutput,
        reviewedAt: row.reviewedAt?.toISOString() ?? null,
        reviewerDecision: row.reviewerDecision,
        reviewerDiagnosis: row.reviewerDiagnosis,
        reviewerNote: row.reviewerNote,
      },
    };
  }

  /** The analysis response rebuilt from the case record for an idempotent replay. Access is
   * checked again by detail(). `device` is not stored, so a replay omits it. */
  async replayResult(principal: AuthenticatedPrincipal, caseId: string) {
    const { data: detail } = await this.detail(principal, caseId);
    const row = await this.prisma.aISkinAnalysisCase.findUniqueOrThrow({ where: { id: caseId } });
    return {
      data: {
        caseId,
        status: detail.status,
        model: row.model,
        modelVersion: row.modelVersion,
        labelsVersion: row.labelsVersion,
        calibrationVersion: null,
        preprocessingVersion: row.preprocessingVersion,
        labelsConfigured: row.labelsConfigured,
        generatedAt: detail.generatedAt,
        images: detail.images,
        aggregate: detail.aggregate,
        triage: detail.triage,
        disclaimer: 'Kết quả AI chỉ hỗ trợ tham khảo và cần bác sĩ đánh giá, không phải chẩn đoán.',
      },
    };
  }

  async review(
    principal: AuthenticatedPrincipal,
    caseId: string,
    dto: ReviewSkinCaseRequest,
    context: RequestContext,
  ) {
    // RolesGuard lets super_administrator through @Roles('doctor'); a clinical
    // review must still come from an actual doctor.
    if (!principal.memberships.some((m) => m.role === 'doctor')) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Chỉ bác sĩ mới được đánh giá ca phân tích da.');
    }
        const row = await this.prisma.aISkinAnalysisCase.findUnique({ where: { id: caseId } });
    if (!row || row.ownerUserId) throw new NotFoundAppError('Không tìm thấy ca phân tích da.');
    if (row.patientId && !(await this.patients.findVisibleById(principal, row.patientId))) {
      throw new NotFoundAppError('Không tìm thấy ca phân tích da.');
    }
    if (dto.decision === 'different_diagnosis' && !dto.diagnosis?.trim()) {
      throw new ValidationAppError([
        {
          field: 'diagnosis',
          code: 'VALIDATION_ERROR',
          message: 'Cần nhập chẩn đoán khi chọn chẩn đoán khác.',
        },
      ]);
    }
    if (dto.decision !== 'accepted' && !dto.note?.trim()) {
      throw new ValidationAppError([
        {
          field: 'note',
          code: 'VALIDATION_ERROR',
          message: 'Cần nhập ghi chú đánh giá khi không chấp nhận kết quả.',
        },
      ]);
    }

    const updated = await this.prisma.aISkinAnalysisCase.updateMany({
      where: { id: caseId, reviewedAt: null },
      data: {
        reviewerDecision: dto.decision,
        reviewerDiagnosis: dto.diagnosis?.trim() ?? null,
        reviewerNote: dto.note?.trim() ?? null,
        reviewedBy: principal.userId,
        reviewedAt: new Date(),
      },
    });
    if (updated.count === 0) {
      throw new ConflictAppError('ALREADY_REVIEWED', 'Ca phân tích da này đã được đánh giá trước đó.');
    }
    const result = await this.prisma.aISkinAnalysisCase.findUniqueOrThrow({
      where: { id: caseId },
    });
    await this.audit.write({
      actorId: principal.userId,
      action: 'ai.skin_analysis_case.reviewed',
      resourceType: 'ai_skin_analysis_case',
      resourceId: caseId,
      patientId: row.patientId,
      organizationId: row.organizationId,
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      result: 'success',
      sourceModule: 'ai-assessment',
      afterRedacted: {
        decision: dto.decision,
        hasAlternativeDiagnosis: !!dto.diagnosis,
        hasNote: !!dto.note,
      },
    });
    return { data: result };
  }

  parseSymptoms(value?: string): string[] {
    if (!value) return [];
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new ValidationAppError([
        {
          field: 'symptoms',
          code: 'VALIDATION_ERROR',
          message: 'Triệu chứng phải là mảng chuỗi dạng JSON.',
        },
      ]);
    }
    if (
      !Array.isArray(parsed) ||
      parsed.length > 30 ||
      !parsed.every((item) => typeof item === 'string' && item.length > 0 && item.length <= 100)
    ) {
      throw new ValidationAppError([
        {
          field: 'symptoms',
          code: 'VALIDATION_ERROR',
          message: 'Triệu chứng chỉ được có tối đa 30 mục không rỗng.',
        },
      ]);
    }
    return [...new Set(parsed.map((item) => item.trim().toLowerCase()))];
  }

  private parseResponse(rawBody: string): Record<string, unknown> {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      throw new AppError(
        'AI_INVALID_RESPONSE',
        'Dịch vụ AI trả về kết quả không hợp lệ. Vui lòng thử lại sau.',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  private decodeReviewArtifact(dataUrl: string, expectedMimeType: string): Buffer {
    const match = /^data:(image\/(?:jpeg|png));base64,([a-zA-Z0-9+/=]+)$/.exec(dataUrl);
    if (!match || match[1] !== expectedMimeType) {
      throw new AppError(
        'AI_INVALID_RESPONSE',
        'Dịch vụ AI trả về ảnh minh họa không hợp lệ. Vui lòng thử lại sau.',
        HttpStatus.BAD_GATEWAY,
      );
    }
    return Buffer.from(match[2], 'base64');
  }

  toDataUrl(mimeType: string, content: Uint8Array): string {
    return `data:${mimeType};base64,${Buffer.from(content).toString('base64')}`;
  }
}
