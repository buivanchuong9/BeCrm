import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AppConfiguration } from '../../core/configuration/configuration';
import { PrismaService } from '../../core/database/prisma.service';
import { NotFoundAppError, ValidationAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { PatientsRepository } from '../patients/patients.repository';
import { RequestContext } from './ai-assessment.service';
import { SelfSkinAnalysisRequest } from './dto/self-skin-analysis.dto';
import { SkinAnalysisCaseService, SkinCaseFiles } from './skin-analysis-case.service';

export const SELF_ANALYSIS_NOTICE =
  'Kết quả do AI tạo ra chỉ để tham khảo, không phải chẩn đoán y khoa và không được ghi vào hồ sơ bệnh án. Hãy đến gặp bác sĩ da liễu để được khám.';

const NOT_FOUND = 'Không tìm thấy ca phân tích da.';
const DAY_MS = 24 * 60 * 60 * 1000;

/** AI skin analysis an account runs for itself: no encounter, no patient link, no clinical
 * record. Every query is filtered by the token's user id. */
@Injectable()
export class SelfSkinAnalysisService {
  constructor(
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly prisma: PrismaService,
    private readonly patients: PatientsRepository,
    private readonly cases: SkinAnalysisCaseService,
  ) {}

  async analyze(
    principal: AuthenticatedPrincipal,
    files: SkinCaseFiles,
    dto: SelfSkinAnalysisRequest,
    context: RequestContext,
  ) {
    if (!files.closeup?.[0]) {
      throw new ValidationAppError([
        { field: 'closeup', code: 'VALIDATION_ERROR', message: 'Cần có ảnh chụp cận cảnh.' },
      ]);
    }
    // A patient account spends its own patient allowance, so self-service cannot double it.
    const ownProfile = await this.patients.findByUserId(principal.userId);
    const { data } = await this.cases.runCaseAnalysis({
      patientId: null,
      organizationId: null,
      encounterId: null,
      ownerUserId: principal.userId,
      quotaPatientId: ownProfile?.id ?? null,
      actorId: principal.userId,
      files,
      bodyRegion: dto.bodyRegion,
      durationDays: dto.durationDays,
      symptoms: this.cases.parseSymptoms(dto.symptoms),
      note: dto.note,
      context,
    });
    // Same record-built shape as a replay and as GET, so the three never differ.
    return this.detail(principal, data.caseId);
  }

  async list(principal: AuthenticatedPrincipal) {
    const rows = await this.prisma.aISkinAnalysisCase.findMany({
      where: { ownerUserId: principal.userId },
      orderBy: { generatedAt: 'desc' },
      take: 100,
    });
    return {
      data: rows.map((row) => ({
        caseId: row.id,
        status: row.status,
        bodyRegion: row.bodyRegion,
        generatedAt: row.generatedAt.toISOString(),
        triage: row.triageOutput,
        notADiagnosis: true,
      })),
    };
  }

  async detail(principal: AuthenticatedPrincipal, caseId: string) {
    const row = await this.prisma.aISkinAnalysisCase.findFirst({
      where: { id: caseId, ownerUserId: principal.userId },
      include: { artifacts: true },
    });
    if (!row) throw new NotFoundAppError(NOT_FOUND);
    const metadata = Array.isArray(row.imageMetadata)
      ? (row.imageMetadata as Array<Record<string, unknown>>)
      : [];
    const artifact = (role: unknown, kind: string) => {
      const found = row.artifacts.find((item) => item.role === role && item.kind === kind);
      return found
        ? {
            width: found.width,
            height: found.height,
            mimeType: found.mimeType,
            dataUrl: this.cases.toDataUrl(found.mimeType, found.content),
          }
        : null;
    };
    return {
      data: {
        caseId: row.id,
        status: row.status,
        bodyRegion: row.bodyRegion,
        durationDays: row.durationDays,
        symptoms: row.symptomSnapshot,
        generatedAt: row.generatedAt.toISOString(),
        model: row.model,
        modelVersion: row.modelVersion,
        labelsVersion: row.labelsVersion,
        preprocessingVersion: row.preprocessingVersion,
        labelsConfigured: row.labelsConfigured,
        // `original` and `heatmap` images are null once the retention period removed them.
        images: metadata.map((image) => {
          const heatmap = artifact(image.role, 'heatmap');
          return {
            ...image,
            original: artifact(image.role, 'review_original'),
            heatmap: heatmap ? { ...(image.heatmap as object), ...heatmap } : null,
          };
        }),
        aggregate: row.aggregateOutput,
        triage: row.triageOutput,
        disclaimer: SELF_ANALYSIS_NOTICE,
        notADiagnosis: true,
      },
    };
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async purgeExpiredImages(now: Date = new Date()): Promise<number> {
    const days = this.config.get('ai', { infer: true }).selfImageRetentionDays;
    const { count } = await this.prisma.aISkinAnalysisArtifact.deleteMany({
      where: {
        case: {
          ownerUserId: { not: null },
          createdAt: { lt: new Date(now.getTime() - days * DAY_MS) },
        },
      },
    });
    return count;
  }
}
