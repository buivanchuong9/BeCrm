import { Injectable } from '@nestjs/common';
import { NotFoundAppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { PatientsRepository, PatientWithDoctor } from './patients.repository';

/**
 * The shared answer to "may this caller see this patient?". It wraps the one
 * visibility rule (PatientsRepository.findVisibleById) and reports a patient the
 * caller cannot see exactly like one that does not exist, so ids cannot be
 * probed. Callers add their own write rules on top.
 */
@Injectable()
export class PatientAccessService {
  constructor(private readonly patients: PatientsRepository) {}

  async loadVisible(
    principal: AuthenticatedPrincipal,
    patientId: string,
  ): Promise<PatientWithDoctor> {
    const patient = await this.patients.findVisibleById(principal, patientId);
    if (!patient) {
      throw new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND');
    }
    return patient;
  }

  isSelf(principal: AuthenticatedPrincipal, patient: { userId: string | null }): boolean {
    return patient.userId !== null && patient.userId === principal.userId;
  }
}
