import { Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { organizationIdsWithAnyRole } from '../../common/authorization/organization-scope.util';

/** Roles that administer user accounts within an organization. */
const USER_ADMIN_ROLES: readonly UserRole[] = ['medical_administrator', 'system_administrator'];

const PLATFORM_ROLE: UserRole = 'super_administrator';

/** A higher number is a more privileged account. Everything not listed is the
 * baseline, so only the administrative tiers need naming. */
const ROLE_RANK: Partial<Record<UserRole, number>> = {
  super_administrator: 3,
  medical_administrator: 2,
  system_administrator: 2,
};
const BASELINE_RANK = 1;

const rankOf = (roles: readonly UserRole[]): number =>
  Math.max(BASELINE_RANK, ...roles.map((role) => ROLE_RANK[role] ?? BASELINE_RANK));

/**
 * Who may read or edit another user's account. A user always manages their own
 * account. super_administrator manages everyone. A medical or system administrator
 * only manages users who share an organization with them, and never an account
 * of a higher tier than their own. An out-of-scope user is reported as missing.
 */
@Injectable()
export class UserAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** Organizations whose users the caller may administer; null means all of them. */
  administeredOrganizationIds(principal: AuthenticatedPrincipal): string[] | null {
    if (principal.memberships.some((m) => m.role === PLATFORM_ROLE)) return null;
    const ids = organizationIdsWithAnyRole(principal, USER_ADMIN_ROLES);
    if (ids.length === 0) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không có quyền truy cập người dùng này.');
    }
    return ids;
  }

  async assertCanRead(principal: AuthenticatedPrincipal, targetUserId: string): Promise<void> {
    await this.authorize(principal, targetUserId, false);
  }

  async assertCanEdit(principal: AuthenticatedPrincipal, targetUserId: string): Promise<void> {
    await this.authorize(principal, targetUserId, true);
  }

  /** An avatar must be a confirmed avatar upload owned by the account it is set on. */
  async assertAvatarUpload(ownerId: string, avatarFileId: string): Promise<void> {
    const upload = await this.prisma.uploadObject.findFirst({
      where: { id: avatarFileId, ownerId, context: 'avatar', status: 'confirmed' },
    });
    if (!upload) {
      throw new ConflictAppError(
        'INVALID_AVATAR_UPLOAD',
        'Ảnh đại diện phải là ảnh đã xác nhận do chính bạn tải lên.',
      );
    }
  }

  private async authorize(
    principal: AuthenticatedPrincipal,
    targetUserId: string,
    editing: boolean,
  ): Promise<void> {
    if (principal.userId === targetUserId) return;
    const organizationIds = this.administeredOrganizationIds(principal);
    if (organizationIds === null) return;

    const targetMemberships = await this.prisma.userMembership.findMany({
      where: { userId: targetUserId, status: 'active' },
      select: { organizationId: true, role: true },
    });
    if (!targetMemberships.some((m) => organizationIds.includes(m.organizationId))) {
      throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    }
    if (
      editing &&
      rankOf(targetMemberships.map((m) => m.role)) >
        rankOf(principal.memberships.map((m) => m.role))
    ) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Bạn không được chỉnh sửa tài khoản có vai trò cao hơn vai trò của bạn.',
      );
    }
  }
}
