import { Injectable } from '@nestjs/common';
import { MeetingRole, Prisma, UserRole } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { ForbiddenAppError, NotFoundAppError } from '../../core/errors/app-error';
import { defaultMessageFor } from '../../core/errors/error-codes';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { PortalId } from '../../core/security/portals';
import { GUEST_ROLES } from './meeting-rules';
import { MeetingRequestContext } from './meeting.types';

export const APPOINTMENT_NOT_FOUND = 'Không tìm thấy lịch hẹn.';

export const APPOINTMENT_SELECT = {
  id: true,
  organizationId: true,
  clinicLocationId: true,
  patientId: true,
  doctorId: true,
  mode: true,
  status: true,
  startAt: true,
  patient: { select: { userId: true, name: true } },
  doctor: { select: { displayName: true } },
} as const;

export type MeetingAppointment = NonNullable<Awaited<ReturnType<MeetingAccessService['find']>>>;

export interface DeniedTarget {
  appointmentId?: string;
  meetingId?: string;
}

/**
 * The one answer to "may this caller take part in this appointment's call?".
 * The patient of the appointment, on the user portal. On the admin portal: the
 * doctor of the appointment, still a doctor of that clinic (the host); and a
 * doctor or nurse the host seated in the call who still has a care relationship
 * with the patient. Nobody else.
 *
 * Like chat, it reads no environment flag and never lets an account holding
 * super_administrator (or a borrowed demo identity) into a consultation.
 */
@Injectable()
export class MeetingAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  assertCaller(principal: AuthenticatedPrincipal, portal: PortalId): void {
    if (
      principal.demoFullAccess ||
      principal.memberships.some((m) => m.role === UserRole.super_administrator)
    ) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Quản trị viên nền tảng không được tham gia cuộc gọi với người bệnh.',
      );
    }
    // Re-checked here because PortalGuard can be widened for some sessions.
    if (principal.portal !== portal) {
      throw new ForbiddenAppError('PORTAL_MISMATCH', defaultMessageFor('PORTAL_MISMATCH'));
    }
  }

  find(appointmentId: string) {
    return this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: APPOINTMENT_SELECT,
    });
  }

  /** Identifiers only: no names, tokens or request bodies. */
  async recordDenial(
    actorId: string,
    context: MeetingRequestContext,
    reason: string,
    { appointmentId, meetingId }: DeniedTarget,
  ): Promise<void> {
    const appointment = appointmentId ? await this.find(appointmentId) : null;
    await this.audit.write({
      actorId,
      action: 'meeting.access_denied',
      resourceType: appointmentId ? 'appointment' : 'meeting',
      resourceId: appointmentId ?? meetingId,
      patientId: appointment?.patientId,
      organizationId: appointment?.organizationId,
      clinicLocationId: appointment?.clinicLocationId,
      requestId: context.requestId,
      ip: context.ip,
      userAgent: context.userAgent,
      result: 'denied',
      reason,
      sourceModule: 'meetings',
      afterRedacted: meetingId ? { meetingId } : null,
    });
  }

  /** An appointment the caller has no part in looks exactly like one that does not exist. */
  async authorize(
    principal: AuthenticatedPrincipal,
    portal: PortalId,
    appointmentId: string,
    context: MeetingRequestContext,
    meetingId?: string,
  ): Promise<{ appointment: MeetingAppointment; role: MeetingRole }> {
    this.assertCaller(principal, portal);
    const appointment = await this.find(appointmentId);
    const role =
      appointment && (await this.roleIn(principal.userId, portal, appointment, meetingId));
    if (appointment && role) return { appointment, role };
    await this.recordDenial(
      principal.userId,
      context,
      appointment ? 'not_a_participant' : 'not_found',
      { appointmentId, meetingId },
    );
    throw new NotFoundAppError(APPOINTMENT_NOT_FOUND);
  }

  /**
   * The caller's part in a call of this appointment, or null. Without a meeting id
   * a guest is looked up in the appointment's latest call.
   */
  async roleIn(
    userId: string,
    portal: PortalId,
    appointment: MeetingAppointment,
    meetingId?: string,
  ): Promise<MeetingRole | null> {
    if (await this.takesPart(userId, portal, appointment)) {
      return portal === 'user' ? MeetingRole.patient : MeetingRole.host;
    }
    if (portal !== 'admin') return null;
    const meeting = await this.prisma.meeting.findFirst({
      where: { id: meetingId, appointmentId: appointment.id },
      orderBy: { startedAt: 'desc' },
      select: { participants: { where: { userId, role: 'clinician', removedAt: null } } },
    });
    if (!meeting?.participants.length) return null;
    return (await this.isEligibleGuest(userId, appointment)) ? MeetingRole.clinician : null;
  }

  /**
   * Staff who may be seated beside the host: an active doctor or nurse of the clinic
   * who already looks after this patient (the same relationships patient chat uses).
   */
  guestWhere(appointment: MeetingAppointment): Prisma.UserWhereInput {
    const now = new Date();
    const { organizationId, clinicLocationId, patientId } = appointment;
    const excluded = [appointment.doctorId, appointment.patient.userId].filter(
      (id): id is string => !!id,
    );
    return {
      status: 'active',
      id: { notIn: excluded },
      memberships: {
        some: {
          status: 'active',
          role: { in: GUEST_ROLES },
          organizationId,
          startsAt: { lte: now },
          AND: [
            { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
            { OR: [{ clinicLocationId: null }, { clinicLocationId }] },
          ],
        },
        none: { role: UserRole.super_administrator, status: 'active' },
      },
      OR: [
        { primaryDoctorOf: { some: { id: patientId } } },
        {
          careTeamOf: {
            some: {
              patientId,
              startsAt: { lte: now },
              OR: [{ endsAt: null }, { endsAt: { gt: now } }],
            },
          },
        },
        {
          doctorAppointments: {
            some: { patientId, organizationId, status: { in: ['upcoming', 'done'] } },
          },
        },
        { currentDoctorEncounters: { some: { patientId, organizationId } } },
      ],
    };
  }

  async isEligibleGuest(userId: string, appointment: MeetingAppointment): Promise<boolean> {
    const found = await this.prisma.user.findFirst({
      where: { AND: [{ id: userId }, this.guestWhere(appointment)] },
      select: { id: true },
    });
    return !!found;
  }

  /** Read from the database, not the access token: both can change during a session. */
  async takesPart(
    userId: string,
    portal: PortalId,
    appointment: Pick<
      MeetingAppointment,
      'organizationId' | 'clinicLocationId' | 'doctorId' | 'patient'
    >,
  ): Promise<boolean> {
    const isParty =
      portal === 'user' ? appointment.patient.userId === userId : appointment.doctorId === userId;
    if (!isParty) return false;

    const now = new Date();
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        status: true,
        memberships: {
          where: {
            status: 'active',
            startsAt: { lte: now },
            OR: [{ endsAt: null }, { endsAt: { gt: now } }],
          },
          select: { role: true, organizationId: true, clinicLocationId: true },
        },
      },
    });
    if (!user || user.status !== 'active') return false;
    if (user.memberships.some((m) => m.role === UserRole.super_administrator)) return false;
    if (portal === 'user') return true;
    return user.memberships.some(
      (m) =>
        m.role === UserRole.doctor &&
        m.organizationId === appointment.organizationId &&
        (m.clinicLocationId === null || m.clinicLocationId === appointment.clinicLocationId),
    );
  }
}
