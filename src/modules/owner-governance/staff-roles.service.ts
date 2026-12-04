import { Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { MfaService } from '../identity/mfa/mfa.service';
import {
  GrantStaffRoleRequest,
  PROMOTABLE_ROLES,
  RevokeStaffRoleRequest,
} from './dto/staff-role.dto';

export interface RequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

const required = (field: string, message: string) =>
  new ValidationAppError([{ field, code: 'VALIDATION_ERROR', message }], message);

/**
 * Turns an existing account into clinical or support staff, and back. Only a platform
 * owner may do it, each change needs that owner's own unused authenticator code and a
 * written reason, and the person's sessions are revoked so the new rights start from a
 * fresh sign-in.
 */
@Injectable()
export class StaffRolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mfa: MfaService,
    private readonly audit: AuditService,
  ) {}

  private assertOwner(principal: AuthenticatedPrincipal) {
    if (!principal.memberships.some((m) => m.role === UserRole.super_administrator)) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Chỉ quản trị cấp cao được đổi vai trò.');
    }
  }

  async board(principal: AuthenticatedPrincipal, search = '') {
    this.assertOwner(principal);
    const q = search.trim().slice(0, 80);
    const matching: Prisma.UserWhereInput = q
      ? {
          OR: [
            { displayName: { contains: q, mode: 'insensitive' } },
            { email: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {};
    const staffRole: Prisma.UserMembershipWhereInput = {
      status: 'active',
      role: { not: UserRole.patient },
    };
    const select = { id: true, email: true, displayName: true } as const;
    const [me, patients, staff, locations, departments] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: principal.userId } }),
      this.prisma.user.findMany({
        where: { ...matching, status: 'active', memberships: { none: staffRole } },
        select,
        orderBy: { displayName: 'asc' },
        take: 50,
      }),
      this.prisma.user.findMany({
        where: {
          ...matching,
          memberships: { some: { status: 'active', role: { in: [...PROMOTABLE_ROLES] } } },
        },
        select: {
          ...select,
          memberships: {
            where: { status: 'active', role: { in: [...PROMOTABLE_ROLES] } },
            select: { role: true, organizationId: true },
          },
        },
        orderBy: { displayName: 'asc' },
        take: 200,
      }),
      this.prisma.clinicLocation.findMany({
        where: { status: 'active' },
        select: { id: true, name: true, organizationId: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.department.findMany({
        where: { status: 'active' },
        select: { id: true, name: true, organizationId: true, clinicLocationId: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    return { mfaEnabled: me.mfaEnabled, patients, staff, locations, departments };
  }

  /** The target must be a real, active account that is not the caller or an owner. */
  private async target(principal: AuthenticatedPrincipal, userId: string) {
    if (userId === principal.userId) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Không thể tự đổi vai trò của mình.');
    }
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { memberships: { where: { status: 'active' } } },
    });
    if (!user) throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    if (user.memberships.some((m) => m.role === UserRole.super_administrator)) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Không đổi được vai trò của quản trị cấp cao.');
    }
    return user;
  }

  async grant(
    principal: AuthenticatedPrincipal,
    dto: GrantStaffRoleRequest,
    context: RequestContext,
  ) {
    this.assertOwner(principal);
    const user = await this.target(principal, dto.userId);
    if (user.status !== 'active') {
      throw new ConflictAppError('CONFLICT', 'Tài khoản chưa kích hoạt hoặc đang bị khóa.');
    }
    const location = await this.prisma.clinicLocation.findFirst({
      where: { id: dto.clinicLocationId, status: 'active' },
    });
    if (!location) throw required('clinicLocationId', 'Cơ sở khám không hợp lệ.');
    const organizationId = location.organizationId;
    if (dto.departmentId) {
      const department = await this.prisma.department.findFirst({
        where: { id: dto.departmentId, organizationId, status: 'active' },
      });
      if (!department || (department.clinicLocationId ?? location.id) !== location.id) {
        throw required('departmentId', 'Khoa không thuộc cơ sở đã chọn.');
      }
    }
    const license = dto.licenseNumber?.trim();
    const doctor = dto.role === 'doctor';
    if (doctor && !dto.departmentId) throw required('departmentId', 'Bác sĩ cần có khoa.');
    if (doctor && !license) {
      throw required('licenseNumber', 'Bác sĩ cần số chứng chỉ hành nghề.');
    }
    if (user.memberships.some((m) => m.role === dto.role && m.organizationId === organizationId)) {
      throw new ConflictAppError('CONFLICT', 'Người này đã có vai trò này.');
    }

    // Spent last, so a typing mistake above does not cost a code.
    await this.mfa.consumeCode(principal.userId, dto.mfaCode);

    try {
      await this.prisma.$transaction(async (tx) => {
        const key = {
          userId: user.id,
          organizationId,
          clinicLocationId: location.id,
          role: dto.role,
        };
        const data = {
          status: 'active' as const,
          startsAt: new Date(),
          endsAt: null,
          departmentId: dto.departmentId ?? null,
        };
        const old = await tx.userMembership.findFirst({ where: key });
        if (old) await tx.userMembership.update({ where: { id: old.id }, data });
        else await tx.userMembership.create({ data: { ...key, ...data } });

        if (doctor) {
          await tx.practitionerProfile.upsert({
            where: { userId: user.id },
            create: { userId: user.id, licenseNumber: license! },
            update: { licenseNumber: license!, status: 'active' },
          });
          const place = {
            practitionerUserId: user.id,
            clinicLocationId: location.id,
            departmentId: dto.departmentId!,
          };
          await tx.practitionerClinicAssignment.upsert({
            where: { practitionerUserId_clinicLocationId_departmentId: place },
            create: { ...place, organizationId },
            update: { active: true },
          });
        }
        await this.revokeSessions(tx, user.id);
        await this.record(tx, principal, 'user_role.promoted', organizationId, dto, context);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictAppError('CONFLICT', 'Số chứng chỉ hành nghề đã thuộc về người khác.');
      }
      throw error;
    }
    return { ok: true };
  }

  async revoke(
    principal: AuthenticatedPrincipal,
    dto: RevokeStaffRoleRequest,
    context: RequestContext,
  ) {
    this.assertOwner(principal);
    const user = await this.target(principal, dto.userId);
    const where = {
      userId: user.id,
      organizationId: dto.organizationId,
      role: dto.role,
      status: 'active' as const,
    };
    if (!(await this.prisma.userMembership.count({ where }))) {
      throw new NotFoundAppError('Người này không có vai trò đó.');
    }
    if (
      dto.role === 'doctor' &&
      (await this.prisma.appointment.count({
        where: {
          doctorId: user.id,
          organizationId: dto.organizationId,
          status: { in: ['pending', 'upcoming'] },
          endAt: { gt: new Date() },
        },
      }))
    ) {
      throw new ConflictAppError(
        'CONFLICT',
        'Bác sĩ còn lịch hẹn sắp tới. Hãy chuyển hoặc hủy lịch trước.',
      );
    }
    await this.mfa.consumeCode(principal.userId, dto.mfaCode);
    await this.prisma.$transaction(async (tx) => {
      await tx.userMembership.updateMany({
        where,
        data: { status: 'revoked', endsAt: new Date() },
      });
      if (dto.role === 'doctor') {
        // Records stay; the person just stops being bookable here.
        await tx.practitionerClinicAssignment.updateMany({
          where: { practitionerUserId: user.id, organizationId: dto.organizationId },
          data: { active: false },
        });
      }
      await this.revokeSessions(tx, user.id);
      await this.record(tx, principal, 'user_role.demoted', dto.organizationId, dto, context);
    });
    return { ok: true };
  }

  private revokeSessions(tx: Prisma.TransactionClient, userId: string) {
    return tx.refreshSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'staff_role_changed' },
    });
  }

  private record(
    tx: Prisma.TransactionClient,
    principal: AuthenticatedPrincipal,
    action: string,
    organizationId: string,
    dto: { userId: string; role: string; reason: string },
    context: RequestContext,
  ) {
    return this.audit.write(
      {
        actorId: principal.userId,
        action,
        resourceType: 'user',
        resourceId: dto.userId,
        organizationId,
        result: 'success',
        reason: dto.reason,
        afterRedacted: { role: dto.role },
        requestId: context.requestId ?? null,
        ip: context.ip ?? null,
        userAgent: context.userAgent ?? null,
      },
      tx,
    );
  }
}
