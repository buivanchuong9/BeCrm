import { Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ForbiddenAppError } from '../../core/errors/app-error';

export interface RoleGrant {
  role: UserRole;
  permissionCode: string;
}

/**
 * The "Role + Permission" half of the authorization decision in the
 * permission model (Resource Scope stays in each module's own policy
 * functions — ownership/membership checks vary too much per resource to
 * generalize here; Feature Flag is FeatureFlagsService).
 *
 * The matrix is read from the database on every check, never from the token and
 * never from a cache, so a grant or revoke applies to the very next request on
 * every instance. Both queries are served by the (role, permission_code) key.
 */
@Injectable()
export class PolicyEngineService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every permission currently granted to any role the caller holds. */
  grantsFor(principal: AuthenticatedPrincipal): Promise<RoleGrant[]> {
    return this.prisma.rolePermission.findMany({
      where: { role: { in: [...new Set(principal.memberships.map((m) => m.role))] } },
      select: { role: true, permissionCode: true },
      orderBy: [{ role: 'asc' }, { permissionCode: 'asc' }],
    });
  }

  /** Optionally narrow to roles held within `organizationId` — pass it
   * whenever the action is scoped to one organization so a role held only in
   * a *different* org can't satisfy the check. */
  async can(
    principal: AuthenticatedPrincipal,
    permissionCode: string,
    organizationId?: string,
  ): Promise<boolean> {
    const heldRoles = new Set(
      principal.memberships
        .filter((m) => !organizationId || m.organizationId === organizationId)
        .map((m) => m.role),
    );
    if (heldRoles.size === 0) return false;
    const grants = await this.prisma.rolePermission.findMany({
      where: { permissionCode, role: { in: [...heldRoles] } },
      select: { role: true, permissionCode: true },
    });
    return grants.some((g) => g.permissionCode === permissionCode && heldRoles.has(g.role));
  }

  /** Organizations in which the caller's own roles grant the permission, or null
   * when it is unlimited (super_administrator). */
  async organizationIdsGranting(
    principal: AuthenticatedPrincipal,
    permissionCode: string,
  ): Promise<string[] | null> {
    if (principal.memberships.some((m) => m.role === 'super_administrator')) return null;
    const organizationIds = [...new Set(principal.memberships.map((m) => m.organizationId))];
    const granted = await Promise.all(
      organizationIds.map(async (id) => ((await this.can(principal, permissionCode, id)) ? id : null)),
    );
    return granted.filter((id): id is string => id !== null);
  }

  /** The permission must come from a role held in `organizationId` itself, so a
   * role in organization A never authorizes an action in organization B.
   * super_administrator is not tied to one organization. */
  async assertInOrganization(
    principal: AuthenticatedPrincipal,
    permissionCode: string,
    organizationId: string,
  ): Promise<void> {
    const isPlatformAdmin = principal.memberships.some((m) => m.role === 'super_administrator');
    await this.assert(principal, permissionCode, isPlatformAdmin ? undefined : organizationId);
  }

  async assert(
    principal: AuthenticatedPrincipal,
    permissionCode: string,
    organizationId?: string,
  ): Promise<void> {
    if (!(await this.can(principal, permissionCode, organizationId))) {
      throw new ForbiddenAppError(
        'PERMISSION_DENIED',
        'Bạn không còn quyền thực hiện thao tác này.',
      );
    }
  }
}
