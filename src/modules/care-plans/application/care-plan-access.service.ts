import { Injectable } from '@nestjs/common';
import { CrmCarePlan } from '@prisma/client';
import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { NotFoundAppError } from '../../../core/errors/app-error';
import { PatientAccessService } from '../../patients/patient-access.service';
import { CarePlansRepository } from '../infrastructure/repositories/care-plans.repository';

/**
 * Shared resolve+authorize step used by every care-plan/activity use case —
 * ported verbatim from operations.service.ts's private `patient()`/`carePlan()`
 * helpers. A care plan is only visible if its patient is visible to the
 * caller (via PatientAccessService's IDOR-safe scoping); the
 * 404 message deliberately distinguishes "Patient not found" from "Care plan
 * not found" exactly as the original did.
 */
@Injectable()
export class CarePlanAccessService {
  constructor(
    private readonly carePlans: CarePlansRepository,
    private readonly access: PatientAccessService,
  ) {}

  assertPatientVisible(principal: AuthenticatedPrincipal, patientId: string) {
    return this.access.loadVisible(principal, patientId);
  }

  async resolveCarePlan(
    principal: AuthenticatedPrincipal,
    carePlanId: string,
  ): Promise<CrmCarePlan> {
    const carePlan = await this.carePlans.findById(carePlanId);
    if (!carePlan) throw new NotFoundAppError('Không tìm thấy kế hoạch chăm sóc.', 'CARE_PLAN_NOT_FOUND');
    await this.assertPatientVisible(principal, carePlan.patientId);
    return carePlan;
  }
}
