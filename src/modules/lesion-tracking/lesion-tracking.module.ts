import { Module } from '@nestjs/common';
import { PatientsModule } from '../patients/patients.module';
import { OwnerGovernanceModule } from '../owner-governance/owner-governance.module';
import { AiAssessmentModule } from '../ai-assessment/ai-assessment.module';
import { OperationsModule } from '../operations/operations.module';
import { ComparisonAnalysisService } from './comparison-analysis.service';
import {
  LesionComparisonsController,
  LesionObservationsController,
  LesionsController,
  PatientLesionsController,
} from './lesion-tracking.controller';
import { LesionTrackingRepository } from './lesion-tracking.repository';
import { LesionTrackingService } from './lesion-tracking.service';
import { UnavailableImageAnalysisAdapter } from './analysis-adapters/unavailable-image-analysis.adapter';
import { DemoImageAnalysisAdapter } from './analysis-adapters/demo-image-analysis.adapter';
import { RealImageAnalysisAdapter } from './analysis-adapters/real-image-analysis.adapter';
import { ScreeningLesionAutotrackListener } from './screening-lesion-autotrack.listener';
import { LesionMeasurementController } from './measurement/lesion-measurement.controller';
import { LesionMeasurementService } from './measurement/lesion-measurement.service';
import { Lesion3dAiClient } from './reconstruction/lesion-3d-ai.client';
import { LesionReconstructionController } from './reconstruction/lesion-reconstruction.controller';
import { LesionReconstructionService } from './reconstruction/lesion-reconstruction.service';
import { SelfSkin3dController } from './reconstruction/self-skin-3d.controller';
import { SelfSkin3dService } from './reconstruction/self-skin-3d.service';

@Module({
  imports: [PatientsModule, OwnerGovernanceModule, AiAssessmentModule, OperationsModule],
  controllers: [
    PatientLesionsController,
    LesionsController,
    LesionObservationsController,
    LesionComparisonsController,
    LesionReconstructionController,
    SelfSkin3dController,
    LesionMeasurementController,
  ],
  providers: [
    LesionTrackingRepository,
    LesionTrackingService,
    ComparisonAnalysisService,
    UnavailableImageAnalysisAdapter,
    DemoImageAnalysisAdapter,
    RealImageAnalysisAdapter,
    ScreeningLesionAutotrackListener,
    Lesion3dAiClient,
    LesionReconstructionService,
    SelfSkin3dService,
    LesionMeasurementService,
  ],
})
export class LesionTrackingModule {}
