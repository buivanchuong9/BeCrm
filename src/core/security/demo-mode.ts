import { UserRole } from '@prisma/client';
import { AuthenticatedPrincipal } from './auth.types';
import { PORTAL_ALLOWED_ROLES } from './portals';

export interface DemoModeSettings {
  superAdminFullAccess: boolean;
  /** The single account the mode applies to (lower case). */
  superAdminEmail: string;
}

/**
 * The only place that decides whether a request gets demo full access. It applies to one
 * configured account, only while it holds super_administrator, only on the admin portal.
 *
 * Access is granted by giving the principal every staff role in the organizations where
 * it already is super_administrator, so the existing role, permission, ownership and
 * visibility checks keep running unchanged. The patient role is never added.
 */
export function applyDemoAccess(
  principal: AuthenticatedPrincipal,
  settings: DemoModeSettings,
): AuthenticatedPrincipal {
  if (
    !settings.superAdminFullAccess ||
    !settings.superAdminEmail ||
    principal.portal !== 'admin' ||
    principal.email.toLowerCase() !== settings.superAdminEmail
  ) {
    return principal;
  }
  const owned = principal.memberships.filter((m) => m.role === UserRole.super_administrator);
  if (!owned.length) return principal;

  const staffRoles = PORTAL_ALLOWED_ROLES.admin.filter(
    (role) => role !== UserRole.super_administrator,
  );
  const added = owned.flatMap((membership) =>
    staffRoles.map((role) => ({ ...membership, clinicLocationId: null, departmentId: null, role })),
  );
  return { ...principal, memberships: [...principal.memberships, ...added], demoFullAccess: true };
}

/** True for a principal that `applyDemoAccess` elevated. */
export function hasDemoFullAccess(principal: AuthenticatedPrincipal): boolean {
  return principal.demoFullAccess === true;
}
