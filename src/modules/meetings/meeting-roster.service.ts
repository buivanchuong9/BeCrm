import { Injectable } from '@nestjs/common';
import { MeetingRole } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { AppError, ConflictAppError, NotFoundAppError } from '../../core/errors/app-error';
import { ERROR_CATALOG } from '../../core/errors/error-codes';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { MeetingAccessService } from './meeting-access.service';
import { GUEST_ROLES, MAX_PARTICIPANTS } from './meeting-rules';
import { MeetingService } from './meeting.service';
import { MeetingRequestContext } from './meeting.types';

const CANDIDATE_LIMIT = 50;
const GUEST_NOT_FOUND = 'Không tìm thấy nhân viên đủ điều kiện để mời.';
const SEAT_NOT_FOUND = 'Không tìm thấy người được mời trong cuộc gọi này.';

/** Who has a place in a call. Only the host changes it; the limit is enforced here. */
@Injectable()
export class MeetingRosterService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: MeetingAccessService,
    private readonly meetings: MeetingService,
  ) {}

  /** Staff the host may still invite into this call. */
  async candidates(
    principal: AuthenticatedPrincipal,
    meetingId: string,
    context: MeetingRequestContext,
  ) {
    const { appointment } = await this.meetings.loadAsHost(principal, meetingId, context);
    const seated = await this.prisma.meetingParticipant.findMany({
      where: { meetingId, removedAt: null },
      select: { userId: true },
    });
    const users = await this.prisma.user.findMany({
      where: {
        AND: [this.access.guestWhere(appointment), { id: { notIn: seated.map((s) => s.userId) } }],
      },
      select: {
        id: true,
        displayName: true,
        memberships: {
          where: { organizationId: appointment.organizationId, status: 'active' },
          select: { role: true },
        },
      },
      orderBy: { displayName: 'asc' },
      take: CANDIDATE_LIMIT,
    });
    return users.map((user) => ({
      userId: user.id,
      displayName: user.displayName,
      staffRole: user.memberships.find((m) => GUEST_ROLES.includes(m.role))?.role ?? null,
    }));
  }

  /** Gives a colleague a seat. Inviting someone already seated changes nothing. */
  async invite(
    principal: AuthenticatedPrincipal,
    meetingId: string,
    userId: string,
    context: MeetingRequestContext,
  ) {
    const { meeting, appointment, role } = await this.meetings.loadAsHost(
      principal,
      meetingId,
      context,
    );
    this.meetings.assertEnabled();
    const refuse = async (error: AppError, reason: string): Promise<never> => {
      await this.audit.write({
        actorId: principal.userId,
        action: 'meeting.invite_refused',
        resourceType: 'meeting',
        resourceId: meetingId,
        patientId: appointment.patientId,
        organizationId: meeting.organizationId,
        clinicLocationId: meeting.clinicLocationId,
        requestId: context.requestId,
        ip: context.ip,
        userAgent: context.userAgent,
        result: 'denied',
        reason,
        sourceModule: 'meetings',
        afterRedacted: { appointmentId: meeting.appointmentId, inviteeUserId: userId },
      });
      throw error;
    };

    const ended = () => new ConflictAppError('MEETING_ENDED', ERROR_CATALOG.MEETING_ENDED.message);
    const blocked = await this.meetings.joinBlock(meeting, appointment, role);
    if (blocked) throw blocked;
    if (!(await this.meetings.hasGroupConsent(appointment.patientId))) {
      return refuse(
        new ConflictAppError(
          'MEETING_GROUP_CONSENT_REQUIRED',
          ERROR_CATALOG.MEETING_GROUP_CONSENT_REQUIRED.message,
        ),
        'group_consent_missing',
      );
    }
    if (!(await this.access.isEligibleGuest(userId, appointment))) {
      return refuse(new NotFoundAppError(GUEST_NOT_FOUND), 'guest_not_eligible');
    }

    // The row lock makes "count, then take a seat" one step for concurrent invitations.
    const outcome = await this.prisma.$transaction(async (tx) => {
      await this.meetings.lock(tx, meetingId);
      const fresh = await tx.meeting.findUniqueOrThrow({ where: { id: meetingId } });
      if (fresh.status !== 'in_progress') return 'ended' as const;
      const existing = await tx.meetingParticipant.findUnique({
        where: { meetingId_userId: { meetingId, userId } },
      });
      if (existing && !existing.removedAt) return existing.id;
      const seats = await tx.meetingParticipant.count({ where: { meetingId, removedAt: null } });
      if (seats >= MAX_PARTICIPANTS) return 'full' as const;

      const data = { invitedByUserId: principal.userId, role: MeetingRole.clinician };
      const seat = existing
        ? await tx.meetingParticipant.update({
            where: { id: existing.id },
            data: { ...data, removedAt: null, tokenIssuedAt: null, state: 'authorized' },
          })
        : await tx.meetingParticipant.create({ data: { ...data, meetingId, userId } });
      await this.audit.write(
        {
          actorId: principal.userId,
          action: 'meeting.participant_invited',
          resourceType: 'meeting',
          resourceId: meetingId,
          patientId: appointment.patientId,
          organizationId: meeting.organizationId,
          clinicLocationId: meeting.clinicLocationId,
          requestId: context.requestId,
          ip: context.ip,
          userAgent: context.userAgent,
          result: 'success',
          sourceModule: 'meetings',
          afterRedacted: { appointmentId: meeting.appointmentId, participantId: seat.id },
        },
        tx,
      );
      const invitee = await tx.userMembership.findFirst({
        where: {
          userId,
          organizationId: meeting.organizationId,
          status: 'active',
          role: { in: GUEST_ROLES },
        },
        select: { role: true },
      });
      await tx.notification.create({
        data: {
          event: 'meeting.invited',
          recipientId: userId,
          recipientRole: invitee?.role ?? 'doctor',
          channel: 'in_app',
          // No patient name: the bell is visible on shared screens.
          message: 'Bạn được mời vào một cuộc gọi khám. Mở trang Tổng quan để vào.',
          relatedPatientId: appointment.patientId,
        },
      });
      return seat.id;
    });

    if (outcome === 'ended') throw ended();
    if (outcome === 'full') {
      return refuse(
        new ConflictAppError('MEETING_FULL', ERROR_CATALOG.MEETING_FULL.message),
        'meeting_full',
      );
    }
    const roster = await this.meetings.roster(meetingId, appointment);
    return roster.find((p) => p.identity === outcome)!;
  }

  /** Takes a guest out of the call. The host and the patient cannot be removed. */
  async remove(
    principal: AuthenticatedPrincipal,
    meetingId: string,
    participantId: string,
    context: MeetingRequestContext,
  ) {
    const { meeting, appointment } = await this.meetings.loadAsHost(principal, meetingId, context);
    const seat = await this.prisma.meetingParticipant.findFirst({
      where: { id: participantId, meetingId, role: MeetingRole.clinician },
    });
    if (!seat) throw new NotFoundAppError(SEAT_NOT_FOUND);
    await this.meetings.revoke(
      meeting,
      seat.id,
      principal.userId,
      'removed_by_host',
      context,
      appointment.patientId,
    );
    return this.meetings.roster(meetingId, appointment);
  }

  /** Running calls this staff member has been invited into. */
  async invitations(principal: AuthenticatedPrincipal) {
    this.access.assertCaller(principal, 'admin');
    if (!this.meetings.enabled) return [];
    const seats = await this.prisma.meetingParticipant.findMany({
      where: {
        userId: principal.userId,
        role: MeetingRole.clinician,
        removedAt: null,
        meeting: { status: 'in_progress', expiresAt: { gt: new Date() } },
      },
      include: { meeting: true },
    });
    const result = [];
    for (const { meeting } of seats) {
      const appointment = await this.access.find(meeting.appointmentId);
      if (!appointment || !(await this.access.isEligibleGuest(principal.userId, appointment))) {
        continue;
      }
      result.push({
        meetingId: meeting.id,
        appointmentId: meeting.appointmentId,
        patientName: appointment.patient.name,
        hostName: appointment.doctor.displayName,
        startedAt: meeting.startedAt,
      });
    }
    return result;
  }
}
