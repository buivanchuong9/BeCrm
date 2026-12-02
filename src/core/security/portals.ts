import { UserRole } from '@prisma/client';

/**
 * The two isolated sign-in surfaces. This file is the only place that knows
 * which roles may hold a session on which portal.
 */
export const PORTAL_IDS = ['user', 'admin'] as const;
export type PortalId = (typeof PORTAL_IDS)[number];

/** Portal a self-registering patient is signed in to. */
export const PATIENT_PORTAL: PortalId = 'user';

const ALL_ROLES: readonly UserRole[] = Object.values(UserRole);

/** Staff set is derived from the enum (everything except `patient`) so a role
 * added to the schema is automatically a staff role and can never be left
 * without a portal. */
export const PORTAL_ALLOWED_ROLES: Readonly<Record<PortalId, readonly UserRole[]>> = {
  user: ALL_ROLES.filter((role) => role === UserRole.patient),
  admin: ALL_ROLES.filter((role) => role !== UserRole.patient),
};

export type PortalOrigins = Readonly<Record<PortalId, string>>;

export function isPortalId(value: unknown): value is PortalId {
  return typeof value === 'string' && (PORTAL_IDS as readonly string[]).includes(value);
}

export function portalAllowsRole(portal: PortalId, role: UserRole): boolean {
  return PORTAL_ALLOWED_ROLES[portal].includes(role);
}

/** Keeps only the memberships whose role belongs to the portal. */
export function filterMembershipsForPortal<T extends { role: UserRole }>(
  memberships: readonly T[],
  portal: PortalId,
): T[] {
  return memberships.filter((membership) => portalAllowsRole(portal, membership.role));
}

/** Exact string comparison against the configured origins. Prefix, substring,
 * case-folding or wildcard matching would let a look-alike host pick a portal. */
export function resolvePortalFromOrigin(
  origin: string | undefined,
  origins: PortalOrigins,
): PortalId | null {
  if (!origin) return null;
  return PORTAL_IDS.find((portal) => origins[portal] === origin) ?? null;
}

/** Portal an account's links (activation, password reset) must point to, derived from
 * its roles through the same map as sign-in. Any staff role wins, because staff must
 * land on the admin host; a patient-only account lands on the user host. Returns null
 * when no role maps to a portal, so the caller fails closed instead of guessing. */
export function portalForRoles(roles: readonly UserRole[]): PortalId | null {
  for (const portal of ['admin', 'user'] as const) {
    if (roles.some((role) => portalAllowsRole(portal, role))) return portal;
  }
  return null;
}
