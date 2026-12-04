import { Injectable, HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../../core/audit/audit.service';
import {
  AppError,
  ForbiddenAppError,
  NotFoundAppError,
} from '../../core/errors/app-error';
import { AppointmentsRepository } from '../appointments/appointments.repository';
import { CheckInTokensRepository, hashToken } from '../appointments/check-in-tokens.repository';
import { EncountersRepository } from '../encounters/encounters.repository';
import { KioskDevicesRepository, secretMatches } from './kiosk-devices.repository';
import { QueueTicketsRepository } from './queue-tickets.repository';
import { toQueueTicketResponse } from './queue-ticket-response.mapper';
import { estimateQueuePosition } from './queue-estimate.util';
import { allocateQueueNumber } from './queue-number-allocator';
import { toClinicDate } from './clinic-date.util';
import { effectiveStatus, enterQueue, notCheckable, peopleAheadOf } from '../visits/visit-flow';
import { CreateCheckInRequest } from './dto/create-check-in.dto';
import { CheckInResponseDto } from './dto/responses/check-in-response.dto';
import { OutboxService } from '../../core/outbox/outbox.service';

export interface RequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

function ticketPrefix(department: string): string {
  const first = department.trim().charAt(0).toUpperCase();
  return /^[A-Z]$/.test(first) ? first : 'Q';
}

@Injectable()
export class CheckInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly kioskDevices: KioskDevicesRepository,
    private readonly checkInTokens: CheckInTokensRepository,
    private readonly appointments: AppointmentsRepository,
    private readonly encounters: EncountersRepository,
    private readonly queueTickets: QueueTicketsRepository,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  async checkIn(
    dto: CreateCheckInRequest,
    context: RequestContext,
  ): Promise<{ data: CheckInResponseDto }> {
    const device = await this.kioskDevices.findById(dto.deviceId);
    if (
      !device ||
      device.status !== 'active' ||
      device.clinicLocationId !== dto.clinicLocationId ||
      !secretMatches(device, dto.deviceSecret)
    ) {
      throw new ForbiddenAppError(
        'KIOSK_DEVICE_UNAUTHORIZED',
        'Thiết bị này chưa được cấp quyền check-in cho bệnh nhân.',
      );
    }

    const tokenRecord = await this.checkInTokens.findByHash(hashToken(dto.token));
    if (!tokenRecord) {
      await this.audit.write({
        actorId: null,
        action: 'qr.validation_failed',
        resourceType: 'appointment_check_in_token',
        result: 'denied',
        reason: 'QR_INVALID: token not found',
        organizationId: device.organizationId,
        clinicLocationId: device.clinicLocationId,
        requestId: context.requestId ?? null,
        ip: context.ip ?? null,
        userAgent: context.userAgent ?? null,
      });
      throw new AppError(
        'QR_INVALID',
        'Mã check-in không hợp lệ.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // Idempotent rescan: a token already used with a still-live ticket replays
    // that ticket instead of failing (patient rescanning a physical QR has no
    // way to resend a client-generated Idempotency-Key).
    if (tokenRecord.status === 'used') {
      const liveTicket = await this.queueTickets.findLiveByAppointmentId(tokenRecord.appointmentId);
      if (liveTicket) {
        await this.audit.write({
          actorId: null,
          action: 'qr.rescan_idempotent',
          resourceType: 'queue_ticket',
          resourceId: liveTicket.id,
          patientId: liveTicket.patientId,
          organizationId: liveTicket.organizationId,
          clinicLocationId: liveTicket.clinicLocationId,
          result: 'success',
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
        });
        return {
          data: { ticket: await this.withEstimate(liveTicket), repeated: true },
        };
      }
    }

    if (tokenRecord.status === 'revoked' || tokenRecord.status === 'replaced') {
      throw new AppError(
        'QR_REVOKED',
        'Mã check-in đã bị thu hồi.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (tokenRecord.status !== 'active') {
      throw new AppError(
        'QR_INVALID',
        'Mã check-in không hợp lệ.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const appointment = await this.appointments.findById(tokenRecord.appointmentId);
    if (appointment && ['pending', 'rejected', 'cancelled'].includes(appointment.status)) {
      throw notCheckable(effectiveStatus(appointment.status, null));
    }
    if (
      !appointment ||
      appointment.status !== 'upcoming' ||
      appointment.clinicLocationId !== dto.clinicLocationId ||
      appointment.clinicLocationId !== tokenRecord.clinicLocationId ||
      appointment.organizationId !== device.organizationId ||
      appointment.patientId !== tokenRecord.patientId
    ) {
      throw new AppError(
        'QR_INVALID',
        'Mã check-in không hợp lệ.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    if (dto.patientId && dto.patientId !== tokenRecord.patientId) {
      throw new AppError(
        'QR_INVALID',
        'Mã check-in không hợp lệ.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const now = Date.now();
    if (now < tokenRecord.validFrom.getTime() || now > tokenRecord.expiresAt.getTime()) {
      throw new AppError(
        'QR_EXPIRED',
        'Mã check-in đã hết hạn.',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    // Already checked in at the desk: the same ticket, never a second one.
    const existing = await this.queueTickets.findLiveByAppointmentId(appointment.id);
    if (existing) {
      return { data: { ticket: await this.withEstimate(existing), repeated: true } };
    }

    const encounter = await this.prisma.medicalEncounter.findUnique({
      where: { appointmentId: appointment.id },
    });
    if (!encounter) {
      throw new NotFoundAppError('Lịch hẹn này chưa có lượt khám liên kết.', 'ENCOUNTER_NOT_FOUND');
    }

    const FALLBACK_TZ = 'Asia/Ho_Chi_Minh';
    const clinicLoc = await this.prisma.clinicLocation.findUnique({
      where: { id: appointment.clinicLocationId },
      select: { timezone: true },
    });
    const clinicDate = toClinicDate(clinicLoc?.timezone || FALLBACK_TZ, appointment.startAt);

    const aheadCount = await this.queueTickets.countWaitingAhead(
      appointment.organizationId,
      appointment.clinicLocationId,
      clinicDate,
      appointment.department,
    );
    const estimate = estimateQueuePosition(aheadCount);

    try {
      const ticket = await this.prisma.$transaction(async (tx) => {
        await enterQueue(tx, appointment, { actorId: null, actorName: 'Máy check-in' });
        const { seqNumber, displayCode } = await allocateQueueNumber(tx, {
          organizationId: appointment.organizationId,
          clinicLocationId: appointment.clinicLocationId,
          clinicDate,
          department: appointment.department,
          prefix: ticketPrefix(appointment.department),
        });

        const created = await this.queueTickets.create(tx, {
          organizationId: appointment.organizationId,
          clinicLocationId: appointment.clinicLocationId,
          appointmentId: appointment.id,
          patientId: appointment.patientId,
          encounterId: encounter.id,
          checkInId: tokenRecord.id,
          sourceType: 'appointment',
          clinicDate,
          number: displayCode,
          seqNumber,
          department: appointment.department,
          serviceStation: appointment.department,
          waitingArea: appointment.department,
          priority: 'normal',
          status: 'waiting',
        });

        const markResult = await this.checkInTokens.markUsed(
          tx,
          tokenRecord.id,
          tokenRecord.version,
          device.id,
        );
        if (markResult.count === 0) {
          throw new AppError('QR_INVALID', 'Mã check-in đã được sử dụng.', HttpStatus.UNPROCESSABLE_ENTITY);
        }

        await tx.medicalEncounter.update({
          where: { id: encounter.id },
          data: {
            queueNumber: created.number,
            peopleAheadInQueue: estimate.peopleAhead,
            estimatedWaitMinutes: estimate.estimatedWaitMinutes,
            version: { increment: 1 },
          },
        });
        await this.encounters.addEvent(tx, encounter.id, 'Checked in via QR code', 'success');

        await this.audit.write(
          {
            actorId: null,
            actorRoleSnapshot: 'kiosk_device',
            action: 'qr.check_in.succeeded',
            resourceType: 'queue_ticket',
            resourceId: created.id,
            patientId: appointment.patientId,
            organizationId: appointment.organizationId,
            clinicLocationId: appointment.clinicLocationId,
            result: 'success',
            requestId: context.requestId ?? null,
            ip: context.ip ?? null,
            userAgent: context.userAgent ?? null,
          },
          tx,
        );
        await this.outbox.write(tx, {
          aggregateType: 'queue_ticket',
          aggregateId: created.id,
          eventType: 'queue.ticket_issued',
          payload: {
            queueTicketId: created.id,
            appointmentId: appointment.id,
            clinicLocationId: appointment.clinicLocationId,
          },
        });

        return created;
      });

      return { data: { ticket: await this.withEstimate(ticket), repeated: false } };
    } catch (err) {
      // Two truly concurrent redemptions of the same never-yet-used token both
      // pass every check above and race to create the ticket — the partial
      // unique index uniq_queue_ticket_live_per_appointment lets exactly one
      // win; the loser replays the winner's ticket instead of erroring.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const liveTicket = await this.queueTickets.findLiveByAppointmentId(
          tokenRecord.appointmentId,
        );
        if (liveTicket) {
          return { data: { ticket: await this.withEstimate(liveTicket), repeated: true } };
        }
      }
      throw err;
    }
  }

  private async withEstimate(
    ticket: NonNullable<Awaited<ReturnType<QueueTicketsRepository['findById']>>>,
  ) {
    const aheadCount =
      (await peopleAheadOf(this.prisma, ticket.appointmentId)) ??
      (await this.queueTickets.countWaitingAhead(
        ticket.organizationId,
        ticket.clinicLocationId,
        ticket.clinicDate,
        ticket.department,
      ));
    return toQueueTicketResponse(ticket, estimateQueuePosition(aheadCount));
  }
}
