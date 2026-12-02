import { UserRole } from '@prisma/client';
import { AuthenticatedPrincipal, MembershipScope } from '../../core/security/auth.types';
import { ForbiddenAppError } from '../../core/errors/app-error';

/**
 * Every scoped query/command must call this (or filter directly in the Prisma
 * query) rather than loading a resource and checking afterward. Returns the
 * matching membership scopes so callers can further restrict by clinic/department.
 */
export function requireOrganizationMembership(
  principal: AuthenticatedPrincipal,
  organizationId: string,
): MembershipScope[] {
  const scopes = principal.memberships.filter((m) => m.organizationId === organizationId);
  if (scopes.length === 0 && !principal.memberships.some((m) => m.role === 'super_administrator')) {
    throw new ForbiddenAppError('CLINIC_SCOPE_DENIED', 'Bạn không thuộc tổ chức này.');
  }
  return scopes;
}

export function isSuperAdministrator(principal: AuthenticatedPrincipal): boolean {
  return principal.memberships.some((m) => m.role === 'super_administrator');
}

/** Organizations in which the principal holds at least one of `roles`. */
export function organizationIdsWithAnyRole(
  principal: AuthenticatedPrincipal,
  roles: readonly UserRole[],
): string[] {
  return [
    ...new Set(
      principal.memberships.filter((m) => roles.includes(m.role)).map((m) => m.organizationId),
    ),
  ];
}
