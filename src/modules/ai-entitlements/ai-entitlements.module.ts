import { Module } from '@nestjs/common';
import { PatientsModule } from '../patients/patients.module';
import {
  AiCommercialRequestsController,
  AiCreditGrantsController,
  SelfAiEntitlementsController,
} from './ai-entitlements.controller';
import { AiEntitlementsService } from './ai-entitlements.service';

@Module({
  imports: [PatientsModule],
  controllers: [
    SelfAiEntitlementsController,
    AiCommercialRequestsController,
    AiCreditGrantsController,
  ],
  providers: [AiEntitlementsService],
  exports: [AiEntitlementsService],
})
export class AiEntitlementsModule {}
