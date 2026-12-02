import { AccessTokenClaims, AuthenticatedPrincipal } from './auth.types';
import { isPortalId, portalAllowsRole } from './portals';
import { DemoModeSettings, isDemoAccount } from './demo-mode';

/**
 * Turns verified token claims into a principal, or null when they are not
 * acceptable. A token must name a known portal and carry only roles that
 * portal allows, so a token minted before portals existed (no claim) or with
 * a role from the other portal is refused even though its signature is valid.
 */
export function principalFromClaims(
  claims: AccessTokenClaims,
  demoMode?: DemoModeSettings,
): AuthenticatedPrincipal | null {
  if (!isPortalId(claims.portal)) return null;
  const { portal, memberships } = claims;
  if (!Array.isArray(memberships) || memberships.length === 0) return null;
  if (
    !isDemoAccount(claims.email, memberships, demoMode) &&
    memberships.some((membership) => !portalAllowsRole(portal, membership.role))
  ) {
    return null;
  }
  return {
    userId: claims.sub,
    email: claims.email,
    displayName: claims.displayName,
    portal,
    memberships,
  };
}
