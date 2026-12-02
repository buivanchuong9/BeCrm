import { Injectable } from '@nestjs/common';
import { AppointmentStatus, EncounterStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../../core/audit/audit.service';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ForbiddenAppError, NotFoundAppError } from '../../core/errors/app-error';
import { PolicyEngineService } from '../../common/authorization/policy-engine.service';
import { PERMISSIONS } from '../../common/authorization/permissions.catalog';

interface RequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

// Clinic locations run on Asia/Ho_Chi_Minh (fixed UTC+7) — same assumption as
// appointments/vn-time.util.ts.
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const AWAITING_REVIEW: EncounterStatus[] = ['checked_in', 'ai_assessed', 'under_doctor_review'];
const AWAITING_RESULTS: EncounterStatus[] = ['awaiting_results', 'results_complete'];
const AWAITING_SIGNATURE: EncounterStatus[] = ['final_review', 'discharge_ready'];
const GROUP_LIMIT = 100;

/** [start, end) of a clinic-local calendar day as UTC instants. */
function clinicDayRange(date?: string): { date: string; start: Date; end: Date } {
  const ymd = date ?? new Date(Date.now() + VN_OFFSET_MS).toISOString().slice(0, 10);
  const start = new Date(Date.parse(`${ymd}T00:00:00.000Z`) - VN_OFFSET_MS);
  return { date: ymd, start, end: new Date(start.getTime() + DAY_MS) };
}

function clinicTime(d: Date): string {
  return new Date(d.getTime() + VN_OFFSET_MS).toISOString().slice(11, 16);
}

function queueNumberToInt(value: string | null): number | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, '');
  return digits ? Number(digits) : null;
}

function severityBand(s: string | null): 'high' | 'moderate' | 'low' | 'unknown' {
  if (s === 'severe' || s === 'life_threatening') return 'high';
  if (s === 'moderate') return 'moderate';
  if (s === 'mild') return 'low';
  return 'unknown';
}

const encounterSummaryInclude = {
  patient: { select: { id: true, name: true, code: true } },
  aiAssessments: { select: { id: true, status: true } },
  doctorReviews: { select: { id: true } },
} satisfies Prisma.MedicalEncounterInclude;

type EncounterWithSummary = Prisma.MedicalEncounterGetPayload<{
  include: typeof encounterSummaryInclude;
}>;

@Injectable()
export class DoctorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly policy: PolicyEngineService,
  ) {}

  /** Doctor identity and scope come only from the token, never the client. */
  private doctorScope(principal: AuthenticatedPrincipal): { organizationIds: string[] } {
    const organizationIds = principal.memberships
      .filter((m) => m.role === 'doctor')
      .map((m) => m.organizationId);
    if (organizationIds.length === 0) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Chức năng này chỉ dành cho bác sĩ.');
    }
    return { organizationIds: [...new Set(organizationIds)] };
  }

  // ---------------------------------------------------------------- 3.1
  async getDashboard(
    principal: AuthenticatedPrincipal,
    query: { date?: string; clinicLocationId?: string },
  ) {
    const { organizationIds } = this.doctorScope(principal);
    const day = clinicDayRange(query.date);
    const now = Date.now();

    const encounters = await this.prisma.medicalEncounter.findMany({
      where: {
        organizationId: { in: organizationIds },
        status: { in: [...AWAITING_REVIEW, ...AWAITING_RESULTS, ...AWAITING_SIGNATURE] },
        OR: [{ currentDoctorId: principal.userId }, { currentDoctorId: null }],
        ...(query.clinicLocationId ? { clinicLocationId: query.clinicLocationId } : {}),
      },
      include: encounterSummaryInclude,
      orderBy: { updatedAt: 'asc' },
      take: GROUP_LIMIT * 3,
    });

    const toSummary = (e: EncounterWithSummary) => ({
      id: e.id,
      patientId: e.patientId,
      patientName: e.patient.name,
      patientCode: e.patient.code,
      status: e.status,
      type: e.type,
      department: e.department,
      room: e.room,
      queueNumber: queueNumberToInt(e.queueNumber),
      hasAiAssessment: e.aiAssessments.some((a) => a.status === 'completed'),
      aiReviewPending:
        e.aiAssessments.some((a) => a.status === 'completed') && e.doctorReviews.length === 0,
      waitingMinutes: Math.max(0, Math.floor((now - e.updatedAt.getTime()) / 60_000)),
      updatedAt: e.updatedAt.toISOString(),
    });

    const group = (statuses: EncounterStatus[], byQueue: boolean) =>
      encounters
        .filter((e) => statuses.includes(e.status))
        .map(toSummary)
        .sort((a, b) => {
          const emergency = Number(b.type === 'emergency') - Number(a.type === 'emergency');
          if (emergency !== 0) return emergency;
          if (byQueue) {
            const qa = a.queueNumber ?? Number.MAX_SAFE_INTEGER;
            const qb = b.queueNumber ?? Number.MAX_SAFE_INTEGER;
            if (qa !== qb) return qa - qb;
          }
          return a.updatedAt.localeCompare(b.updatedAt);
        })
        .slice(0, GROUP_LIMIT);

    const awaitingReview = group(AWAITING_REVIEW, true);
    const awaitingResults = group(AWAITING_RESULTS, false);
    const awaitingSignature = group(AWAITING_SIGNATURE, false);

    const appointmentRows = await this.prisma.appointment.findMany({
      where: {
        doctorId: principal.userId,
        organizationId: { in: organizationIds },
        status: { not: 'cancelled' },
        startAt: { gte: day.start, lt: day.end },
        ...(query.clinicLocationId ? { clinicLocationId: query.clinicLocationId } : {}),
      },
      include: {
        patient: { select: { name: true } },
        encounter: { select: { id: true } },
      },
      orderBy: { startAt: 'asc' },
    });
    const appointmentsToday = appointmentRows.map((a) => ({
      id: a.id,
      patientId: a.patientId,
      patientName: a.patient.name,
      time: clinicTime(a.startAt),
      startAt: a.startAt.toISOString(),
      endAt: a.endAt.toISOString(),
      mode: a.mode,
      department: a.department,
      encounterId: a.encounter?.id ?? null,
      status: a.status,
    }));

    return {
      date: day.date,
      counts: {
        awaitingReview: awaitingReview.length,
        awaitingResults: awaitingResults.length,
        awaitingSignature: awaitingSignature.length,
        appointmentsToday: appointmentsToday.length,
      },
      awaitingReview,
      awaitingResults,
      awaitingSignature,
      appointmentsToday,
    };
  }

  // ---------------------------------------------------------------- 3.2
  async listMyPatients(
    principal: AuthenticatedPrincipal,
    query: {
      search?: string;
      scope: 'mine' | 'organization';
      page: number;
      limit: number;
      sort: 'lastEncounterAt:desc' | 'name:asc';
    },
    context: RequestContext,
  ) {
    const { organizationIds } = this.doctorScope(principal);

    if (query.scope === 'organization') {
      const allowed = await this.policy.can(principal, PERMISSIONS.PATIENT_READ_ORG);
      if (!allowed) {
        throw new ForbiddenAppError(
          'AUTH_FORBIDDEN',
          `Thao tác này yêu cầu quyền "${PERMISSIONS.PATIENT_READ_ORG}".`,
        );
      }
    }

    const search = query.search?.trim();
    const now = new Date();
    const where: Prisma.PatientWhereInput = {
      organizationId: { in: organizationIds },
      ...(query.scope === 'mine'
        ? {
            OR: [
              { primaryDoctorId: principal.userId },
              {
                careTeam: {
                  some: {
                    userId: principal.userId,
                    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
                  },
                },
              },
              { encounters: { some: { currentDoctorId: principal.userId } } },
              { appointments: { some: { doctorId: principal.userId } } },
            ],
          }
        : {}),
      ...(search
        ? {
            AND: [
              {
                OR: [
                  { name: { contains: search, mode: 'insensitive' } },
                  { code: { contains: search, mode: 'insensitive' } },
                  { phone: { contains: search } },
                ],
              },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.PatientOrderByWithRelationInput[] =
      query.sort === 'name:asc' ? [{ name: 'asc' }] : [{ updatedAt: 'desc' }];

    // Default sort pages by patient.updatedAt then orders the page by last
    // encounter; `name:asc` is fully DB-paged.
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.patient.count({ where }),
      this.prisma.patient.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        select: {
          id: true,
          code: true,
          name: true,
          gender: true,
          dob: true,
          phone: true,
          primaryDoctorId: true,
          encounters: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, status: true, createdAt: true },
          },
        },
      }),
    ]);

    const patientIds = rows.map((r) => r.id);
    const [activeEncounters, alertCounts] = await Promise.all([
      this.prisma.medicalEncounter.findMany({
        where: {
          patientId: { in: patientIds },
          status: { notIn: ['closed', 'record_signed', 'post_visit_monitoring', 'follow_up_linked'] },
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true, patientId: true },
      }),
      this.prisma.dermatologyAdverseEvent.groupBy({
        by: ['patientId'],
        where: { patientId: { in: patientIds }, status: 'OPEN' },
        _count: { _all: true },
      }),
    ]);
    const activeByPatient = new Map<string, string>();
    for (const e of activeEncounters) {
      if (!activeByPatient.has(e.patientId)) activeByPatient.set(e.patientId, e.id);
    }
    const alertsByPatient = new Map(alertCounts.map((a) => [a.patientId, a._count._all]));

    let items = rows.map((p) => {
      const last = p.encounters[0];
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        avatarUrl: null,
        gender: p.gender,
        dob: p.dob.toISOString().slice(0, 10),
        phone: p.phone,
        lastEncounterAt: last ? last.createdAt.toISOString() : null,
        lastEncounterId: last?.id ?? null,
        lastEncounterStatus: last?.status ?? null,
        activeEncounterId: activeByPatient.get(p.id) ?? null,
        primaryDoctorId: p.primaryDoctorId,
        openAlerts: alertsByPatient.get(p.id) ?? 0,
      };
    });
    if (query.sort === 'lastEncounterAt:desc') {
      items = items.sort((a, b) => (b.lastEncounterAt ?? '').localeCompare(a.lastEncounterAt ?? ''));
    }

    await this.audit.write({
      actorId: principal.userId,
      action: 'doctor.patient_list.read',
      resourceType: 'patient_list',
      organizationId: organizationIds[0] ?? null,
      result: 'success',
      severity: 'info',
      sourceModule: 'doctors',
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
    });

    return { items, page: query.page, limit: query.limit, total };
  }

  // ---------------------------------------------------------------- 3.3
  async listMyAppointments(
    principal: AuthenticatedPrincipal,
    query: {
      date?: string;
      from?: string;
      to?: string;
      status?: AppointmentStatus;
      page: number;
      limit: number;
    },
  ) {
    const { organizationIds } = this.doctorScope(principal);
    let range: { gte: Date; lt: Date };
    if (query.from || query.to) {
      const from = clinicDayRange(query.from ?? query.to);
      const to = clinicDayRange(query.to ?? query.from);
      range = { gte: from.start, lt: to.end };
    } else {
      const day = clinicDayRange(query.date);
      range = { gte: day.start, lt: day.end };
    }
    const where: Prisma.AppointmentWhereInput = {
      doctorId: principal.userId,
      organizationId: { in: organizationIds },
      startAt: range,
      ...(query.status ? { status: query.status } : {}),
    };

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.appointment.count({ where }),
      this.prisma.appointment.findMany({
        where,
        orderBy: { startAt: 'asc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        include: {
          patient: { select: { id: true, name: true, code: true } },
          encounter: { select: { id: true } },
        },
      }),
    ]);

    const items = rows.map((a) => ({
      id: a.id,
      patientId: a.patientId,
      patientName: a.patient.name,
      time: clinicTime(a.startAt),
      startAt: a.startAt.toISOString(),
      endAt: a.endAt.toISOString(),
      mode: a.mode,
      department: a.department,
      encounterId: a.encounter?.id ?? null,
      status: a.status,
      patient: { id: a.patient.id, name: a.patient.name, code: a.patient.code },
      checkedIn: a.encounter !== null,
    }));
    return { items, page: query.page, limit: query.limit, total };
  }

  // ---------------------------------------------------------------- 3.4
  async getClinicalSummary(
    principal: AuthenticatedPrincipal,
    patientId: string,
    context: RequestContext,
  ) {
    const { organizationIds } = this.doctorScope(principal);
    const now = new Date();

    // Out-of-scope patients look identical to missing ones (404, not 403).
    const patient = await this.prisma.patient.findFirst({
      where: {
        id: patientId,
        organizationId: { in: organizationIds },
        OR: [
          { primaryDoctorId: principal.userId },
          {
            careTeam: {
              some: { userId: principal.userId, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
            },
          },
          { encounters: { some: { currentDoctorId: principal.userId } } },
          { appointments: { some: { doctorId: principal.userId } } },
        ],
      },
      select: { id: true, organizationId: true },
    });
    if (!patient) {
      throw new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND');
    }

    const [allergies, medications, lastDiagnosis, lastEncounters, activeLesions, pendingAiReviews] =
      await Promise.all([
        this.prisma.allergyIntolerance.findMany({
          where: {
            patientId,
            active: true,
            enteredInErrorAt: null,
            verificationStatus: { notIn: ['superseded', 'entered_in_error'] },
          },
          orderBy: { recordedAt: 'desc' },
          select: { substance: true, severity: true, recordedAt: true },
        }),
        this.prisma.patientCurrentMedication.findMany({
          where: { patientId, active: true },
          orderBy: { addedAt: 'desc' },
          select: { medicationName: true, dosage: true, frequency: true, startedAt: true, addedAt: true },
        }),
        this.prisma.doctorDiagnosis.findFirst({
          where: {
            encounter: { patientId },
            status: { in: ['confirmed', 'signed', 'revised'] },
            revisedBy: null,
          },
          orderBy: { recordedAt: 'desc' },
          select: { id: true, conditionName: true, conditionCode: true, recordedAt: true },
        }),
        this.prisma.medicalEncounter.findMany({
          where: { patientId },
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: { id: true, createdAt: true, status: true, department: true },
        }),
        this.prisma.lesion.count({ where: { patientId, status: 'ACTIVE' } }),
        this.prisma.aIPreliminaryAssessment.count({
          where: {
            encounter: { patientId },
            status: 'completed',
            supersededById: null,
            reviews: { none: {} },
          },
        }),
      ]);

    await this.audit.write({
      actorId: principal.userId,
      action: 'doctor.clinical_summary.read',
      resourceType: 'patient',
      resourceId: patientId,
      patientId,
      organizationId: patient.organizationId,
      result: 'success',
      severity: 'info',
      sourceModule: 'doctors',
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
    });

    return {
      patientId,
      allergies: allergies.map((a) => ({
        substance: a.substance,
        severity: severityBand(a.severity),
        recordedAt: a.recordedAt.toISOString(),
      })),
      activeMedications: medications.map((m) => ({
        name: m.medicationName,
        dose: [m.dosage, m.frequency].filter(Boolean).join(' · ') || null,
        startedAt: (m.startedAt ?? m.addedAt).toISOString(),
      })),
      lastDiagnosis: lastDiagnosis
        ? {
            id: lastDiagnosis.id,
            name: lastDiagnosis.conditionName,
            code: lastDiagnosis.conditionCode,
            confirmedAt: lastDiagnosis.recordedAt.toISOString(),
          }
        : null,
      lastEncounters: lastEncounters.map((e) => ({
        id: e.id,
        createdAt: e.createdAt.toISOString(),
        status: e.status,
        department: e.department,
      })),
      activeLesions,
      pendingAiReviews,
    };
  }
}
