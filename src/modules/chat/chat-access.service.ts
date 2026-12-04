import { Injectable } from '@nestjs/common';
import { AppointmentStatus, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { ForbiddenAppError, NotFoundAppError } from '../../core/errors/app-error';
import { defaultMessageFor } from '../../core/errors/error-codes';
import { AuthenticatedPrincipal, MembershipScope } from '../../core/security/auth.types';
import { PortalId } from '../../core/security/portals';

/** Sees every conversation of its clinic. */
const SUPERVISOR_ROLE = UserRole.medical_administrator;
/** Sees a conversation only through a care relationship with the patient. */
const CLINICIAN_ROLES: readonly UserRole[] = [UserRole.doctor, UserRole.nurse];
export const CHAT_STAFF_ROLES: readonly UserRole[] = [...CLINICIAN_ROLES, SUPERVISOR_ROLE];
/** An appointment in one of these states is a care relationship. */
export const CARE_APPOINTMENT_STATUSES: AppointmentStatus[] = ['pending', 'upcoming', 'done'];

export const CONVERSATION_NOT_FOUND = 'Không tìm thấy hội thoại.';

/**
 * The one answer to "may this caller touch this conversation?". Every chat query
 * goes through here.
 *
 * Deliberately independent of every environment flag: it reads only the portal
 * and memberships of the session. An account holding super_administrator never
 * reaches chat content, whatever other roles it carries or has been lent.
 */
@Injectable()
export class ChatAccessService {
  constructor(private readonly prisma: PrismaService) {}

  assertNotPlatformAdmin(principal: AuthenticatedPrincipal): void {
    if (principal.memberships.some((m) => m.role === UserRole.super_administrator)) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Quản trị viên nền tảng không được xem hay gửi nội dung trao đổi với bệnh nhân.',
      );
    }
  }

  /** Re-checked here because PortalGuard can be widened for some sessions. */
  assertPortal(principal: AuthenticatedPrincipal, portal: PortalId): void {
    if (principal.portal !== portal) {
      throw new ForbiddenAppError('PORTAL_MISMATCH', defaultMessageFor('PORTAL_MISMATCH'));
    }
  }

  /** Filter matching exactly the conversations the caller may see on its portal. */
  scope(principal: AuthenticatedPrincipal): Prisma.ChatConversationWhereInput {
    this.assertNotPlatformAdmin(principal);
    if (principal.portal === 'user') return { patient: { userId: principal.userId } };
    return this.staffScope(principal);
  }

  private staffScope(principal: AuthenticatedPrincipal): Prisma.ChatConversationWhereInput {
    const memberships = principal.memberships.filter((m) => CHAT_STAFF_ROLES.includes(m.role));
    if (memberships.length === 0) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Vai trò của bạn không được dùng hộp thư bệnh nhân.',
      );
    }
    return {
      OR: memberships.map((membership) => ({
        AND: [
          this.clinicFilter(membership),
          ...(membership.role === SUPERVISOR_ROLE
            ? []
            : [this.careFilter(principal.userId, membership.organizationId)]),
        ],
      })),
    };
  }

  /** A membership limited to one location does not reach the other locations. */
  private clinicFilter(membership: MembershipScope): Prisma.ChatConversationWhereInput {
    return {
      organizationId: membership.organizationId,
      ...(membership.clinicLocationId
        ? { OR: [{ clinicLocationId: null }, { clinicLocationId: membership.clinicLocationId }] }
        : {}),
    };
  }

  private careFilter(userId: string, organizationId: string): Prisma.ChatConversationWhereInput {
    const now = new Date();
    return {
      OR: [
        { assignedStaffId: userId },
        { patient: { primaryDoctorId: userId } },
        {
          patient: {
            careTeam: {
              some: {
                userId,
                startsAt: { lte: now },
                OR: [{ endsAt: null }, { endsAt: { gt: now } }],
              },
            },
          },
        },
        {
          patient: {
            appointments: {
              some: { doctorId: userId, organizationId, status: { in: CARE_APPOINTMENT_STATUSES } },
            },
          },
        },
        { patient: { encounters: { some: { currentDoctorId: userId, organizationId } } } },
      ],
    };
  }

  /** A conversation the caller cannot see looks exactly like one that does not exist. */
  async loadVisible(principal: AuthenticatedPrincipal, conversationId: string) {
    const conversation = await this.prisma.chatConversation.findFirst({
      where: { AND: [{ id: conversationId }, this.scope(principal)] },
    });
    if (!conversation) throw new NotFoundAppError(CONVERSATION_NOT_FOUND);
    return conversation;
  }

  isSupervisor(principal: AuthenticatedPrincipal, organizationId: string): boolean {
    return principal.memberships.some(
      (m) => m.role === SUPERVISOR_ROLE && m.organizationId === organizationId,
    );
  }

  /** Role recorded on a message: the caller's chat role in that clinic. */
  senderRole(principal: AuthenticatedPrincipal, organizationId: string): UserRole {
    if (principal.portal === 'user') return UserRole.patient;
    const roles = principal.memberships
      .filter((m) => m.organizationId === organizationId)
      .map((m) => m.role);
    const role = CHAT_STAFF_ROLES.find((candidate) => roles.includes(candidate));
    if (!role)
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Bạn không có quyền gửi tin tại phòng khám này.',
      );
    return role;
  }
}
