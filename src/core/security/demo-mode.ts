import { UserRole } from '@prisma/client';
import { AuthenticatedPrincipal } from './auth.types';
import { filterMembershipsForPortal, PORTAL_ALLOWED_ROLES, PortalId } from './portals';

export interface DemoModeSettings {
  superAdminFullAccess: boolean;
  /** The single account the mode applies to (lower case). */
  superAdminEmail: string;
}

/** The one configured account, while the mode is on and it holds super_administrator. */
export function isDemoAccount(
  email: string,
  memberships: ReadonlyArray<{ role: UserRole }>,
  settings: DemoModeSettings | undefined,
): boolean {
  return Boolean(
    settings?.superAdminFullAccess &&
      settings.superAdminEmail &&
      email.toLowerCase() === settings.superAdminEmail &&
      memberships.some((m) => m.role === UserRole.super_administrator),
  );
}

/** Memberships a session on `portal` may carry. Everyone is limited to the portal's roles;
 * the demo account keeps all of its roles on either portal. */
export function membershipsForSession<T extends { role: UserRole }>(
  memberships: readonly T[],
  portal: PortalId,
  email: string,
  settings: DemoModeSettings | undefined,
): T[] {
  return isDemoAccount(email, memberships, settings)
    ? [...memberships]
    : filterMembershipsForPortal(memberships, portal);
}

/**
 * Demo full access, for one account and on both portals: it gets every staff role in the
 * organizations where it already is super_administrator, so the existing role, permission,
 * ownership and visibility checks keep running unchanged. The patient role is never added.
 */
export function applyDemoAccess(
  principal: AuthenticatedPrincipal,
  settings: DemoModeSettings | undefined,
): AuthenticatedPrincipal {
  if (!isDemoAccount(principal.email, principal.memberships, settings)) return principal;

  const owned = principal.memberships.filter((m) => m.role === UserRole.super_administrator);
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
