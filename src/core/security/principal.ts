import { AccessTokenClaims, AuthenticatedPrincipal } from './auth.types';
import { isPortalId, portalAllowsRole } from './portals';

/**
 * Turns verified token claims into a principal, or null when they are not
 * acceptable. A token must name a known portal and carry only roles that
 * portal allows, so a token minted before portals existed (no claim) or with
 * a role from the other portal is refused even though its signature is valid.
 */
export function principalFromClaims(claims: AccessTokenClaims): AuthenticatedPrincipal | null {
  if (!isPortalId(claims.portal)) return null;
  const { portal, memberships } = claims;
  if (!Array.isArray(memberships) || memberships.length === 0) return null;
  if (memberships.some((membership) => !portalAllowsRole(portal, membership.role))) return null;
  return {
    userId: claims.sub,
    email: claims.email,
    displayName: claims.displayName,
    portal,
    memberships,
  };
}
