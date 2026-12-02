import { Module } from '@nestjs/common';
import { EncountersModule } from '../encounters/encounters.module';
import {
  EncounterAiAssessmentController,
  AiAssessmentDetailController,
} from './ai-assessment.controller';
import { AiAssessmentService } from './ai-assessment.service';
import { AiAssessmentRepository } from './ai-assessment.repository';
import { SkinAnalysisController } from './skin-analysis.controller';
import { SkinAnalysisService } from './skin-analysis.service';
import { PatientsModule } from '../patients/patients.module';
import { SkinAnalysisCaseController } from './skin-analysis-case.controller';
import { SkinAnalysisCaseService } from './skin-analysis-case.service';
import { SelfSkinAnalysisController } from './self-skin-analysis.controller';
import { SkinCaseIdempotencyInterceptor } from './skin-case-idempotency.interceptor';
import { SelfSkinIdempotencyInterceptor } from './self-skin-idempotency.interceptor';
import { SelfSkinAnalysisService } from './self-skin-analysis.service';
import { AiEntitlementsModule } from '../ai-entitlements/ai-entitlements.module';

@Module({
  imports: [EncountersModule, PatientsModule, AiEntitlementsModule],
  controllers: [
    EncounterAiAssessmentController,
    AiAssessmentDetailController,
    SkinAnalysisController,
    SkinAnalysisCaseController,
    SelfSkinAnalysisController,
  ],
  providers: [
    AiAssessmentService,
    AiAssessmentRepository,
    SkinAnalysisService,
    SkinAnalysisCaseService,
    SelfSkinAnalysisService,
    SelfSkinIdempotencyInterceptor,
    SkinCaseIdempotencyInterceptor,
  ],
  exports: [AiAssessmentRepository, SkinAnalysisCaseService],
})
export class AiAssessmentModule {}
