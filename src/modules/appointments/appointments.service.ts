import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppointmentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../../core/audit/audit.service';
import { OutboxService } from '../../core/outbox/outbox.service';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import {
  ConflictAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { toOffsetPage } from '../../core/pagination/pagination.util';
import { PatientsRepository } from '../patients/patients.repository';
import { EncountersRepository } from '../encounters/encounters.repository';
import { AppointmentsRepository } from './appointments.repository';
import { CheckInTokensRepository } from './check-in-tokens.repository';
import {
  resolveAppointmentListScope,
  assertCanBook,
  assertCanModify,
  assertCanMarkMissed,
  assertCanManageCheckInToken,
  assertCanRevokeCheckInToken,
} from './policies/appointment-policies';
import {
  checkInPeriod,
  effectiveStatus,
  ensureVisit,
  lockVisit,
  noteStatus,
  VisitStatus,
} from '../visits/visit-flow';
import { visitQr } from '../visits/visit-qr';
import { toAppointmentResponse, toCheckInTokenIssuedResponse } from './appointment-response.mapper';
import { CreateAppointmentRequest } from './dto/create-appointment.dto';
import { CancelAppointmentRequest } from './dto/cancel-appointment.dto';
import { RescheduleAppointmentRequest } from './dto/reschedule-appointment.dto';
import { MarkMissedRequest } from './dto/mark-missed.dto';
import { RevokeCheckInTokenRequest } from './dto/revoke-check-in-token.dto';
import { PractitionersService } from '../practitioners/practitioners.service';
import { PolicyEngineService } from '../../common/authorization/policy-engine.service';
import { PERMISSIONS } from '../../common/authorization/permissions.catalog';

export interface RequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly appointments: AppointmentsRepository,
    private readonly checkInTokens: CheckInTokensRepository,
    private readonly patients: PatientsRepository,
    private readonly encounters: EncountersRepository,
    private readonly practitioners: PractitionersService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly policyEngine: PolicyEngineService,
    private readonly config: ConfigService,
  ) {}

  async list(
    principal: AuthenticatedPrincipal,
    query: {
      page: number;
      limit: number;
      status?: AppointmentStatus;
      doctorId?: string;
      dateFrom?: string;
      dateTo?: string;
      clinicLocationId?: string;
    },
  ) {
    const scope = resolveAppointmentListScope(principal);
    const dateFrom = query.dateFrom ? new Date(query.dateFrom) : undefined;
    const dateTo = query.dateTo ? new Date(query.dateTo) : undefined;

    if (scope.mode === 'patient') {
      const patient = await this.patients.findByUserId(principal.userId);
      if (!patient) {
        return { data: [], meta: { page: 1, limit: query.limit, total: 0, totalPages: 1 } };
      }
      const { rows, total } = await this.appointments.listForPatient(
        patient.id,
        { status: query.status, dateFrom, dateTo },
        query.page,
        query.limit,
      );
      const page = toOffsetPage(rows.map(toAppointmentResponse), total, query.page, query.limit);
      return { data: page.data, meta: page.meta };
    }

    if (scope.mode === 'doctor') {
      const { rows, total } = await this.appointments.listForDoctor(
        principal.userId,
        { status: query.status, dateFrom, dateTo },
        query.page,
        query.limit,
      );
      const page = toOffsetPage(rows.map(toAppointmentResponse), total, query.page, query.limit);
      return { data: page.data, meta: page.meta };
    }

    const { rows, total } = await this.appointments.listForOrganizations({
      organizationIds: scope.mode === 'organizations' ? scope.organizationIds : null,
      status: query.status,
      doctorId: query.doctorId,
      dateFrom,
      dateTo,
      page: query.page,
      limit: query.limit,
    });
    const page = toOffsetPage(rows.map(toAppointmentResponse), total, query.page, query.limit);
    return { data: page.data, meta: page.meta };
  }

  async getDetail(principal: AuthenticatedPrincipal, appointmentId: string) {
    const appointment = await this.appointments.findVisibleById(principal, appointmentId);
    if (!appointment) {
      throw new NotFoundAppError('Không tìm thấy lịch hẹn với mã định danh đã cung cấp.', 'APPOINTMENT_NOT_FOUND');
    }
    const encounter = await this.prisma.medicalEncounter.findUnique({
      where: { appointmentId },
      select: { id: true },
    });
    return { data: { ...toAppointmentResponse(appointment), encounterId: encounter?.id ?? null } };
  }

  private async resolvePatientUserId(patientId: string): Promise<string | null> {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: { userId: true },
    });
    return patient?.userId ?? null;
  }

  async book(
    principal: AuthenticatedPrincipal,
    dto: CreateAppointmentRequest,
    context: RequestContext,
  ) {
    assertCanBook(principal);
    // Multi-role staff/owner accounts can also carry a patient membership for
    // UAT. Privileged booking roles take precedence; otherwise the supplied
    // onBehalfOfPatientId would be silently ignored and the appointment could
    // be attached to the operator's own patient record.
    const canBookOnBehalf = principal.memberships.some(
      (membership) => membership.role === 'receptionist',
    );
    const isPatientCaller =
      !canBookOnBehalf && principal.memberships.some((membership) => membership.role === 'patient');

    const patient = isPatientCaller
      ? await this.patients.findByUserId(principal.userId)
      : dto.onBehalfOfPatientId
        ? await this.patients.findVisibleById(principal, dto.onBehalfOfPatientId)
        : null;
    if (!isPatientCaller && !dto.onBehalfOfPatientId) {
      throw new ValidationAppError(
        [{ field: 'onBehalfOfPatientId', code: 'VALIDATION_FAILED' }],
        'Cần chọn bệnh nhân (onBehalfOfPatientId) khi đặt lịch thay mặt bệnh nhân.',
      );
    }
    if (!patient) {
      throw new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const {
        assignment,
        startsAt: startAt,
        endsAt: endAt,
      } = await this.practitioners.consumeSlot(tx, dto.slotId);
      if (assignment.organizationId !== patient.organizationId) {
        throw new NotFoundAppError('Không tìm thấy khung giờ hẹn.');
      }
      const appointment = await this.appointments.create(tx, {
        organizationId: patient.organizationId,
        clinicLocationId: assignment.clinicLocationId,
        patientId: patient.id,
        doctorId: assignment.practitionerUserId,
        department: assignment.department.code,
        consultationType: dto.consultationType ?? null,
        mode: dto.mode,
        startAt,
        endAt,
      });
      await tx.appointmentHistory.create({
        data: {
          appointmentId: appointment.id,
          actorId: principal.userId,
          action: 'booked',
          toStatus: 'upcoming',
          startsAt: startAt,
          endsAt: endAt,
        },
      });

      const encounter = await this.encounters.create(tx, {
        organizationId: patient.organizationId,
        clinicLocationId: assignment.clinicLocationId,
        patientId: patient.id,
        appointmentId: appointment.id,
        type: dto.mode === 'video' ? 'remote' : 'standard',
        origin: 'appointment',
        status: 'registered',
        department: assignment.department.code,
      });
      await this.encounters.addEvent(tx, encounter.id, 'Created from appointment booking', 'info');

      // The visit sheet and its QR code exist as soon as the booking does, or neither does.
      await ensureVisit(tx, appointment, { by: principal.displayName, visitReason: dto.reason });
      await visitQr(tx, appointment.id, this.config.getOrThrow<string>('auth.fieldEncryptionKey'));
      const owner = await tx.patient.findUniqueOrThrow({
        where: { id: patient.id },
        select: { userId: true },
      });
      for (const [recipientRole, recipientId] of [
        ['doctor', appointment.doctorId],
        ['patient', owner.userId],
      ] as const) {
        if (!recipientId) continue;
        await tx.notification.create({
          data: {
            event: 'visit.booked',
            recipientId,
            recipientRole,
            channel: 'in_app',
            message: 'Đã đặt lịch khám.',
            relatedPatientId: patient.id,
          },
        });
      }

      const { record: tokenRecord, rawToken } = await this.checkInTokens.issue(tx, {
        appointmentId: appointment.id,
        patientId: patient.id,
        clinicLocationId: assignment.clinicLocationId,
        ...checkInPeriod(startAt),
      });

      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'appointment.booked',
          resourceType: 'appointment',
          resourceId: appointment.id,
          patientId: patient.id,
          organizationId: patient.organizationId,
          clinicLocationId: assignment.clinicLocationId,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
        },
        tx,
      );
      await this.outbox.write(tx, {
        aggregateType: 'appointment',
        aggregateId: appointment.id,
        eventType: 'appointment.booked',
        payload: { appointmentId: appointment.id, patientId: patient.id },
      });
      await this.outbox.write(tx, {
        aggregateType: 'appointment',
        aggregateId: appointment.id,
        eventType: 'appointment.qr_issued',
        payload: { appointmentId: appointment.id, patientId: patient.id },
      });

      return { appointment, encounter, tokenRecord, rawToken };
    });

    return {
      data: {
        ...toAppointmentResponse(created.appointment),
        encounterId: created.encounter.id,
        checkInToken: toCheckInTokenIssuedResponse(created.tokenRecord, created.rawToken),
      },
    };
  }

  /** Changing one's own appointment is part of booking; changing someone else's
   * is appointment management. */
  private assertChangePermission(
    principal: AuthenticatedPrincipal,
    patientUserId: string | null,
  ): Promise<void> {
    const isOwnAppointment = patientUserId === principal.userId;
    return this.policyEngine.assert(
      principal,
      isOwnAppointment ? PERMISSIONS.APPOINTMENT_BOOK : PERMISSIONS.APPOINTMENT_MANAGE,
    );
  }

  private async assertModifiable(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
  ): Promise<{
    appointment: NonNullable<Awaited<ReturnType<AppointmentsRepository['findVisibleById']>>>;
    isPatientCaller: boolean;
  }> {
    const appointment = await this.appointments.findVisibleById(principal, appointmentId);
    if (!appointment) {
      throw new NotFoundAppError('Không tìm thấy lịch hẹn với mã định danh đã cung cấp.', 'APPOINTMENT_NOT_FOUND');
    }
    const patientUserId = await this.resolvePatientUserId(appointment.patientId);
    assertCanModify(principal, appointment, patientUserId);
    await this.assertChangePermission(principal, patientUserId);
    const isPatientCaller =
      patientUserId !== null &&
      patientUserId === principal.userId &&
      !principal.memberships.some((m) =>
        ['receptionist', 'medical_administrator', 'super_administrator'].includes(m.role),
      );
    if (isPatientCaller) {
      const encounter = await this.prisma.medicalEncounter.findUnique({
        where: { appointmentId },
        select: { status: true },
      });
      if (encounter && encounter.status !== 'registered') {
        throw new ConflictAppError(
          'APPOINTMENT_NOT_CANCELLABLE',
          'Lượt khám đã qua bước check-in. Vui lòng liên hệ lễ tân.',
        );
      }
    }
    return { appointment, isPatientCaller };
  }

  /**
   * These older APIs follow the visit state machine too: once the patient is checked in
   * the appointment is still `upcoming`, so its own status is not enough.
   */
  private async assertVisitStatus(
    tx: Prisma.TransactionClient,
    appointment: { id: string; status: AppointmentStatus },
    allowed: VisitStatus[],
    message: string,
  ): Promise<void> {
    const visit = await lockVisit(tx, appointment.id);
    if (!allowed.includes(effectiveStatus(appointment.status, visit?.status))) {
      throw new ConflictAppError('APPOINTMENT_NOT_CANCELLABLE', message);
    }
  }

  async cancel(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    dto: CancelAppointmentRequest,
    context: RequestContext,
  ) {
    const { appointment, isPatientCaller } = await this.assertModifiable(principal, appointmentId);
    if (appointment.status !== 'upcoming') {
      throw new ConflictAppError(
        'APPOINTMENT_NOT_CANCELLABLE',
        'Chỉ có thể thực hiện thao tác này với lịch hẹn sắp diễn ra.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.assertVisitStatus(
        tx,
        appointment,
        isPatientCaller ? ['confirmed'] : ['confirmed', 'waiting'],
        isPatientCaller
          ? 'Lượt khám đã qua bước check-in. Vui lòng liên hệ lễ tân.'
          : 'Bệnh nhân đã vào khám, không hủy lịch được.',
      );
      const result = await tx.appointment.updateMany({
        where: { id: appointmentId, version: dto.version, status: 'upcoming' },
        data: { status: 'cancelled', cancelReason: dto.reason ?? null, version: { increment: 1 } },
      });
      if (result.count === 0) {
        throw new ConflictAppError(
          'OPTIMISTIC_LOCK_FAILED',
          'Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại.',
        );
      }
      await this.checkInTokens.revokeActive(tx, appointmentId, 'Appointment cancelled');
      await noteStatus(tx, appointmentId, 'cancelled', principal.displayName, dto.reason ?? null);
      // A patient who was waiting leaves the old queue screens as well.
      await tx.queueTicket.updateMany({
        where: {
          appointmentId,
          status: { in: ['waiting', 'called', 'acknowledged', 'skipped'] },
        },
        data: { status: 'cancelled', cancelledAt: new Date(), version: { increment: 1 } },
      });
      await tx.appointmentHistory.create({
        data: {
          appointmentId,
          actorId: principal.userId,
          action: 'cancelled',
          fromStatus: appointment.status,
          toStatus: 'cancelled',
          startsAt: appointment.startAt,
          endsAt: appointment.endAt,
          reason: dto.reason ?? null,
        },
      });
      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'appointment.cancelled',
          resourceType: 'appointment',
          resourceId: appointmentId,
          patientId: appointment.patientId,
          organizationId: appointment.organizationId,
          reason: dto.reason ?? null,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
        },
        tx,
      );
      await this.outbox.write(tx, {
        aggregateType: 'appointment',
        aggregateId: appointmentId,
        eventType: 'appointment.cancelled',
        payload: { appointmentId, patientId: appointment.patientId, reason: dto.reason ?? null },
      });
      return tx.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
    });

    return { data: toAppointmentResponse(updated) };
  }

  async reschedule(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    dto: RescheduleAppointmentRequest,
    context: RequestContext,
  ) {
    const { appointment } = await this.assertModifiable(principal, appointmentId);
    if (appointment.status !== 'upcoming') {
      throw new ConflictAppError(
        'APPOINTMENT_NOT_CANCELLABLE',
        'Chỉ có thể thực hiện thao tác này với lịch hẹn sắp diễn ra.',
      );
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      await this.assertVisitStatus(
        tx,
        appointment,
        ['confirmed'],
        'Bệnh nhân đã check-in, không đổi lịch được.',
      );
      const {
        assignment,
        startsAt: newStartAt,
        endsAt: newEndAt,
      } = await this.practitioners.consumeSlot(tx, dto.slotId, appointmentId);
      if (
        assignment.organizationId !== appointment.organizationId ||
        assignment.clinicLocationId !== appointment.clinicLocationId ||
        assignment.practitionerUserId !== appointment.doctorId
      ) {
        throw new ConflictAppError(
          'APPOINTMENT_SLOT_UNAVAILABLE',
          'Đổi lịch không được thay đổi bác sĩ hoặc cơ sở khám của lịch hẹn.',
        );
      }
      const result = await this.appointments.updateSlot(
        tx,
        appointmentId,
        dto.version,
        newStartAt,
        newEndAt,
      );
      if (result.count === 0) {
        throw new ConflictAppError(
          'OPTIMISTIC_LOCK_FAILED',
          'Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại.',
        );
      }
      const issuedToken = await this.checkInTokens.issue(tx, {
        appointmentId,
        patientId: appointment.patientId,
        clinicLocationId: appointment.clinicLocationId,
        ...checkInPeriod(newStartAt),
      });
      await tx.appointmentHistory.create({
        data: {
          appointmentId,
          actorId: principal.userId,
          action: 'rescheduled',
          fromStatus: appointment.status,
          toStatus: 'upcoming',
          startsAt: newStartAt,
          endsAt: newEndAt,
        },
      });
      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'appointment.rescheduled',
          resourceType: 'appointment',
          resourceId: appointmentId,
          patientId: appointment.patientId,
          organizationId: appointment.organizationId,
          changedFields: ['startAt', 'endAt'],
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
        },
        tx,
      );
      await this.outbox.write(tx, {
        aggregateType: 'appointment',
        aggregateId: appointmentId,
        eventType: 'appointment.rescheduled',
        payload: {
          appointmentId,
          patientId: appointment.patientId,
          startsAt: newStartAt.toISOString(),
          endsAt: newEndAt.toISOString(),
        },
      });
      const updatedAppointment = await tx.appointment.findUniqueOrThrow({
        where: { id: appointmentId },
      });
      return { updatedAppointment, issuedToken };
    });

    return {
      data: {
        ...toAppointmentResponse(updated.updatedAppointment),
        checkInToken: toCheckInTokenIssuedResponse(
          updated.issuedToken.record,
          updated.issuedToken.rawToken,
        ),
      },
    };
  }

  async markMissed(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    dto: MarkMissedRequest,
    context: RequestContext,
  ) {
    const appointment = await this.appointments.findVisibleById(principal, appointmentId);
    if (!appointment) {
      throw new NotFoundAppError('Không tìm thấy lịch hẹn với mã định danh đã cung cấp.', 'APPOINTMENT_NOT_FOUND');
    }
    assertCanMarkMissed(principal, appointment);
    await this.policyEngine.assert(principal, PERMISSIONS.APPOINTMENT_MANAGE);
    if (appointment.status !== 'upcoming') {
      throw new ConflictAppError(
        'APPOINTMENT_NOT_CANCELLABLE',
        'Chỉ có thể thực hiện thao tác này với lịch hẹn sắp diễn ra.',
      );
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.assertVisitStatus(
        tx,
        appointment,
        ['confirmed'],
        'Bệnh nhân đã check-in, không đánh dấu không đến được.',
      );
      const result = await tx.appointment.updateMany({
        where: { id: appointmentId, version: dto.version, status: 'upcoming' },
        data: { status: 'missed', version: { increment: 1 } },
      });
      if (result.count === 0) {
        throw new ConflictAppError(
          'OPTIMISTIC_LOCK_FAILED',
          'Lịch hẹn vừa được người khác cập nhật. Vui lòng tải lại và thử lại.',
        );
      }
      await noteStatus(tx, appointmentId, 'no_show', principal.displayName);
      await tx.appointmentHistory.create({
        data: {
          appointmentId,
          actorId: principal.userId,
          action: 'missed',
          fromStatus: appointment.status,
          toStatus: 'missed',
          startsAt: appointment.startAt,
          endsAt: appointment.endAt,
        },
      });
      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'appointment.missed_marked',
          resourceType: 'appointment',
          resourceId: appointmentId,
          patientId: appointment.patientId,
          organizationId: appointment.organizationId,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
        },
        tx,
      );
      return tx.appointment.findUniqueOrThrow({ where: { id: appointmentId } });
    });

    return { data: toAppointmentResponse(updated) };
  }

  async issueCheckInToken(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    context: RequestContext,
  ) {
    const appointment = await this.appointments.findVisibleById(principal, appointmentId);
    if (!appointment) {
      throw new NotFoundAppError('Không tìm thấy lịch hẹn với mã định danh đã cung cấp.', 'APPOINTMENT_NOT_FOUND');
    }
    const patientUserId = await this.resolvePatientUserId(appointment.patientId);
    assertCanManageCheckInToken(principal, appointment, patientUserId);
    await this.assertChangePermission(principal, patientUserId);
    if (appointment.status !== 'upcoming') {
      throw new ConflictAppError(
        'APPOINTMENT_NOT_CANCELLABLE',
        'Chỉ cấp mã check-in cho lịch hẹn sắp diễn ra.',
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const issued = await this.checkInTokens.issue(tx, {
        appointmentId,
        patientId: appointment.patientId,
        clinicLocationId: appointment.clinicLocationId,
        ...checkInPeriod(appointment.startAt),
      });
      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'appointment.check_in_token.issued',
          resourceType: 'appointment_check_in_token',
          resourceId: issued.record.id,
          patientId: appointment.patientId,
          organizationId: appointment.organizationId,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
        },
        tx,
      );
      return issued;
    });

    return { data: toCheckInTokenIssuedResponse(result.record, result.rawToken) };
  }

  async revokeCheckInToken(
    principal: AuthenticatedPrincipal,
    appointmentId: string,
    dto: RevokeCheckInTokenRequest,
    context: RequestContext,
  ) {
    const appointment = await this.appointments.findVisibleById(principal, appointmentId);
    if (!appointment) {
      throw new NotFoundAppError('Không tìm thấy lịch hẹn với mã định danh đã cung cấp.', 'APPOINTMENT_NOT_FOUND');
    }
    assertCanRevokeCheckInToken(principal, appointment);
    await this.policyEngine.assert(principal, PERMISSIONS.APPOINTMENT_MANAGE);

    await this.prisma.$transaction(async (tx) => {
      const result = await this.checkInTokens.revokeActive(tx, appointmentId, dto.reason);
      if (result.count === 0) {
        throw new NotFoundAppError('Không có mã check-in nào đang hiệu lực để thu hồi.');
      }
      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'appointment.check_in_token.revoked',
          resourceType: 'appointment_check_in_token',
          resourceId: appointmentId,
          patientId: appointment.patientId,
          organizationId: appointment.organizationId,
          reason: dto.reason,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
        },
        tx,
      );
    });

    return { data: { revoked: true } };
  }
}
