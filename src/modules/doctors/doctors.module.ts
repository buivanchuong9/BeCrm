import { Module } from '@nestjs/common';
import { DoctorsController, PatientClinicalSummaryController } from './doctors.controller';
import { DoctorsService } from './doctors.service';

/**
 * Doctor-facing read models (dashboard, "my patients", "my appointments",
 * pre-visit clinical summary). Read-only; PrismaService, AuditService and
 * PolicyEngineService are provided by global modules.
 */
@Module({
  controllers: [DoctorsController, PatientClinicalSummaryController],
  providers: [DoctorsService],
})
export class DoctorsModule {}
