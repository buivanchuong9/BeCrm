import { HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../../core/audit/audit.service';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { AppError, ForbiddenAppError, ValidationAppError } from '../../core/errors/app-error';
import {
  CreateAllergyDto,
  CorrectAllergyDto,
  EnterInErrorDto,
  AllergyKnowledgeAssessmentDto,
} from './dto/allergy.dto';
import { toAllergyDto } from './lifetime-medical-record.mapper';
import { PatientsRepository } from './patients.repository';

// Roles allowed to clinically verify or correct allergy records.
const CLINICIAN_ROLES = new Set(['doctor', 'nurse', 'admin', 'staff']);

function isClinician(principal: AuthenticatedPrincipal): boolean {
  return principal.memberships.some((m) => CLINICIAN_ROLES.has(m.role));
}

@Injectable()
export class AllergiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly patients: PatientsRepository,
  ) {}

  /** Same visibility rule as every other patient-scoped endpoint. A patient the
   * caller cannot see is reported as missing so ids cannot be probed. */
  private async loadVisiblePatient(principal: AuthenticatedPrincipal, patientId: string) {
    const patient = await this.patients.findVisibleById(principal, patientId);
    if (!patient) {
      throw new AppError('PATIENT_NOT_FOUND', 'Không tìm thấy bệnh nhân.', HttpStatus.NOT_FOUND);
    }
    return patient;
  }

  /** Visibility alone is read access (receptionists and administrators can see
   * patients they must not author clinical history for). */
  private assertCanRecordFor(
    principal: AuthenticatedPrincipal,
    patient: { userId: string | null },
  ): void {
    const isSelf = patient.userId !== null && patient.userId === principal.userId;
    if (isSelf || isClinician(principal)) return;
    throw new ForbiddenAppError(
      'AUTH_FORBIDDEN',
      'Chỉ chính bệnh nhân hoặc nhân viên y tế mới được ghi nhận thông tin dị ứng.',
    );
  }

  /** Body references must point at this patient's own data, otherwise a caller
   * could attach records to someone else's encounter or another tenant's clinic. */
  private async assertReferencesBelongToPatient(
    patient: { id: string; organizationId: string },
    refs: { encounterId?: string; clinicLocationId?: string },
  ): Promise<void> {
    const [encounter, clinicLocation] = await Promise.all([
      refs.encounterId
        ? this.prisma.medicalEncounter.findFirst({
            where: { id: refs.encounterId, patientId: patient.id },
            select: { id: true },
          })
        : null,
      refs.clinicLocationId
        ? this.prisma.clinicLocation.findFirst({
            where: { id: refs.clinicLocationId, organizationId: patient.organizationId },
            select: { id: true },
          })
        : null,
    ]);
    const details = [
      ...(refs.encounterId && !encounter
        ? [
            {
              field: 'encounterId',
              code: 'REFERENCE_NOT_OWNED',
              message: 'Lượt khám không thuộc bệnh nhân này.',
            },
          ]
        : []),
      ...(refs.clinicLocationId && !clinicLocation
        ? [
            {
              field: 'clinicLocationId',
              code: 'REFERENCE_NOT_OWNED',
              message: 'Cơ sở khám không thuộc tổ chức của bệnh nhân này.',
            },
          ]
        : []),
    ];
    if (details.length > 0) {
      throw new ValidationAppError(details, 'Dữ liệu tham chiếu không thuộc bệnh nhân này.');
    }
  }

  private async assertAllergyBelongsToPatient(allergyId: string, patientId: string) {
    const row = await this.prisma.allergyIntolerance.findUnique({ where: { id: allergyId } });
    if (!row || row.patientId !== patientId) {
      throw new AppError('ALLERGY_NOT_FOUND', 'Không tìm thấy bản ghi dị ứng.', HttpStatus.NOT_FOUND);
    }
    return row;
  }

  async list(principal: AuthenticatedPrincipal, patientId: string) {
    await this.loadVisiblePatient(principal, patientId);
    const rows = await this.prisma.allergyIntolerance.findMany({
      where: { patientId },
      orderBy: [{ active: 'desc' }, { recordedAt: 'desc' }],
    });
    return rows.map(toAllergyDto);
  }

  async create(principal: AuthenticatedPrincipal, patientId: string, dto: CreateAllergyDto) {
    const patient = await this.loadVisiblePatient(principal, patientId);
    this.assertCanRecordFor(principal, patient);
    await this.assertReferencesBelongToPatient(patient, dto);

    // Check for NKA conflict: if there is an existing NKA assessment, adding
    // a new allergy is a safety conflict. We record it anyway but emit a
    // conflict audit event so a clinician can reconcile.
    const nkaAssessment = await this.prisma.allergyKnowledgeAssessment.findFirst({
      where: { patientId, knowledgeState: 'no_known_allergies' },
      orderBy: { assessedAt: 'desc' },
    });

    const row = await this.prisma.allergyIntolerance.create({
      data: {
        patientId,
        organizationId: patient.organizationId,
        clinicLocationId: dto.clinicLocationId ?? null,
        encounterId: dto.encounterId ?? null,
        category: dto.category,
        substance: dto.substance,
        substanceCode: dto.substanceCode ?? null,
        reaction: dto.reaction ?? null,
        severity: dto.severity ?? null,
        onsetDate: dto.onsetDate ? new Date(dto.onsetDate) : null,
        note: dto.note ?? null,
        sourceType: 'patient_reported',
        verificationStatus: 'patient_reported',
        recordedByUserId: principal.userId,
      },
    });

    const auditAction = nkaAssessment ? 'allergy.created.nka_conflict' : 'allergy.created';

    await this.audit.write({
      actorId: principal.userId,
      action: auditAction,
      resourceType: 'allergy_intolerance',
      resourceId: row.id,
      patientId,
      organizationId: patient.organizationId,
      result: 'success',
    });

    return toAllergyDto(row);
  }

  async verify(principal: AuthenticatedPrincipal, patientId: string, allergyId: string) {
    // Patients cannot verify their own allergy records.
    if (!isClinician(principal)) {
      throw new ForbiddenAppError(
        'CLINICIAN_REQUIRED',
        'Chỉ nhân viên y tế mới được xác minh bản ghi dị ứng.',
      );
    }

    const patient = await this.loadVisiblePatient(principal, patientId);
    const existing = await this.assertAllergyBelongsToPatient(allergyId, patientId);

    if (
      existing.verificationStatus === 'superseded' ||
      existing.verificationStatus === 'entered_in_error'
    ) {
      throw new AppError(
        'ALLERGY_IMMUTABLE',
        'Bản ghi này đã bị thay thế hoặc đánh dấu nhập sai nên không thể xác minh.',
        HttpStatus.CONFLICT,
      );
    }

    const prevStatus = existing.verificationStatus;
    const row = await this.prisma.allergyIntolerance.update({
      where: { id: allergyId },
      data: {
        verificationStatus: 'clinician_verified',
        verifiedByUserId: principal.userId,
        verifiedAt: new Date(),
        sourceType: 'clinical_assessment',
      },
    });

    await this.audit.write({
      actorId: principal.userId,
      action: 'allergy.verified',
      resourceType: 'allergy_intolerance',
      resourceId: row.id,
      patientId,
      organizationId: patient.organizationId,
      result: 'success',
      beforeRedacted: { verificationStatus: prevStatus },
      afterRedacted: { verificationStatus: 'clinician_verified' },
    });

    return toAllergyDto(row);
  }

  /**
   * Clinician correction: creates a new record that supersedes the old one.
   * The old record becomes immutable (verificationStatus = 'superseded').
   * The new record references old.id via supersedesId.
   */
  async correct(
    principal: AuthenticatedPrincipal,
    patientId: string,
    allergyId: string,
    dto: CorrectAllergyDto,
  ) {
    if (!isClinician(principal)) {
      throw new ForbiddenAppError(
        'CLINICIAN_REQUIRED',
        'Chỉ nhân viên y tế mới được chỉnh sửa bản ghi dị ứng.',
      );
    }

    const patient = await this.loadVisiblePatient(principal, patientId);
    const existing = await this.assertAllergyBelongsToPatient(allergyId, patientId);
    await this.assertReferencesBelongToPatient(patient, dto);

    if (
      existing.verificationStatus === 'superseded' ||
      existing.verificationStatus === 'entered_in_error'
    ) {
      throw new AppError(
        'ALLERGY_IMMUTABLE',
        'Bản ghi này đã bị thay thế hoặc đã được đánh dấu nhập sai.',
        HttpStatus.CONFLICT,
      );
    }

    const [, newRow] = await this.prisma.$transaction([
      // Mark old record as superseded (immutable from this point)
      this.prisma.allergyIntolerance.update({
        where: { id: allergyId },
        data: { verificationStatus: 'superseded', active: false },
      }),
      // Create the corrected record referencing the old one
      this.prisma.allergyIntolerance.create({
        data: {
          patientId,
          organizationId: patient.organizationId,
          clinicLocationId: dto.clinicLocationId ?? existing.clinicLocationId,
          encounterId: dto.encounterId ?? existing.encounterId,
          category: dto.category ?? existing.category,
          substance: dto.substance ?? existing.substance,
          substanceCode:
            dto.substanceCode !== undefined ? dto.substanceCode : existing.substanceCode,
          reaction: dto.reaction !== undefined ? dto.reaction : existing.reaction,
          severity: dto.severity !== undefined ? dto.severity : existing.severity,
          onsetDate:
            dto.onsetDate !== undefined
              ? dto.onsetDate
                ? new Date(dto.onsetDate)
                : null
              : existing.onsetDate,
          note: dto.note !== undefined ? dto.note : existing.note,
          sourceType: 'clinical_assessment',
          verificationStatus: 'clinician_verified',
          recordedByUserId: principal.userId,
          verifiedByUserId: principal.userId,
          verifiedAt: new Date(),
          supersedesId: allergyId,
        },
      }),
    ]);

    await this.audit.write({
      actorId: principal.userId,
      action: 'allergy.corrected',
      resourceType: 'allergy_intolerance',
      resourceId: newRow.id,
      patientId,
      organizationId: patient.organizationId,
      result: 'success',
      reason: dto.reason,
      beforeRedacted: { allergyId },
      afterRedacted: { newAllergyId: newRow.id },
    });

    return toAllergyDto(newRow);
  }

  /**
   * Mark a record as entered-in-error. Requires a reason. The record is
   * made inactive and its verificationStatus is set to 'entered_in_error'.
   * The record remains queryable for audit purposes.
   */
  async enterInError(
    principal: AuthenticatedPrincipal,
    patientId: string,
    allergyId: string,
    dto: EnterInErrorDto,
  ) {
    if (!isClinician(principal)) {
      throw new ForbiddenAppError(
        'CLINICIAN_REQUIRED',
        'Chỉ nhân viên y tế mới được đánh dấu bản ghi là nhập sai.',
      );
    }

    const patient = await this.loadVisiblePatient(principal, patientId);
    const existing = await this.assertAllergyBelongsToPatient(allergyId, patientId);

    if (
      existing.verificationStatus === 'superseded' ||
      existing.verificationStatus === 'entered_in_error'
    ) {
      throw new AppError(
        'ALLERGY_ALREADY_RESOLVED',
        'Bản ghi này đã bị thay thế hoặc đã được đánh dấu nhập sai.',
        HttpStatus.CONFLICT,
      );
    }

    const row = await this.prisma.allergyIntolerance.update({
      where: { id: allergyId },
      data: {
        verificationStatus: 'entered_in_error',
        active: false,
        enteredInErrorAt: new Date(),
        enteredInErrorByUserId: principal.userId,
        note: dto.reason,
      },
    });

    await this.audit.write({
      actorId: principal.userId,
      action: 'allergy.entered_in_error',
      resourceType: 'allergy_intolerance',
      resourceId: row.id,
      patientId,
      organizationId: patient.organizationId,
      result: 'success',
      reason: dto.reason,
    });

    return toAllergyDto(row);
  }

  /**
   * Record an explicit allergy knowledge state assessment.
   * - NO_KNOWN_ALLERGIES requires a clinician.
   * - Adding a known allergy after an NKA assessment creates a conflict event.
   */
  async assessKnowledgeState(
    principal: AuthenticatedPrincipal,
    patientId: string,
    dto: AllergyKnowledgeAssessmentDto,
  ) {
    if (dto.knowledgeState === 'no_known_allergies' || dto.knowledgeState === 'known_allergies') {
      if (!isClinician(principal)) {
        throw new ForbiddenAppError(
          'CLINICIAN_REQUIRED',
          'Chỉ nhân viên y tế mới được đánh giá tình trạng hiểu biết về dị ứng.',
        );
      }
    }

    const patient = await this.loadVisiblePatient(principal, patientId);
    this.assertCanRecordFor(principal, patient);
    await this.assertReferencesBelongToPatient(patient, dto);

    // Safety check: recording NKA when verified allergies exist is a conflict.
    if (dto.knowledgeState === 'no_known_allergies') {
      const activeVerified = await this.prisma.allergyIntolerance.count({
        where: {
          patientId,
          active: true,
          verificationStatus: 'clinician_verified',
        },
      });
      if (activeVerified > 0) {
        throw new AppError(
          'NKA_CONFLICT',
          'Không thể ghi nhận "không có dị ứng" vì bệnh nhân còn dị ứng đã được nhân viên y tế xác minh.',
          HttpStatus.CONFLICT,
        );
      }
    }

    const assessment = await this.prisma.allergyKnowledgeAssessment.create({
      data: {
        patientId,
        organizationId: patient.organizationId,
        clinicLocationId: dto.clinicLocationId ?? null,
        encounterId: dto.encounterId ?? null,
        knowledgeState: dto.knowledgeState,
        assessedByUserId: principal.userId,
        note: dto.note ?? null,
      },
    });

    await this.audit.write({
      actorId: principal.userId,
      action: 'allergy.knowledge_state_assessed',
      resourceType: 'allergy_knowledge_assessment',
      resourceId: assessment.id,
      patientId,
      organizationId: patient.organizationId,
      result: 'success',
      afterRedacted: { knowledgeState: dto.knowledgeState },
    });

    return {
      id: assessment.id,
      knowledgeState: assessment.knowledgeState,
      assessedAt: assessment.assessedAt.toISOString(),
      assessedByUserId: assessment.assessedByUserId,
      organizationId: assessment.organizationId,
    };
  }
}
