import type { CookieOptions } from 'express';
import { RefreshCookiePolicy } from '../../core/security/portal-cookies';

export const REFRESH_COOKIE_PATH = '/api/v1/auth';

/** Security attributes must be identical when setting and clearing the
 * refresh cookie. Otherwise browsers may retain a scoped cookie while the
 * response appears to have cleared a different one. No `domain` is ever set:
 * the cookie is host-only, so the two portals cannot read each other's. */
export function refreshCookieSecurityOptions(policy: RefreshCookiePolicy): CookieOptions {
  return {
    httpOnly: true,
    secure: policy.cookieSecure,
    sameSite: policy.cookieSameSite,
    path: REFRESH_COOKIE_PATH,
    priority: 'high',
  };
}

export function refreshCookieSetOptions(
  policy: RefreshCookiePolicy,
  expiresAt: Date,
  nowMs = Date.now(),
): CookieOptions {
  return {
    ...refreshCookieSecurityOptions(policy),
    expires: expiresAt,
    maxAge: Math.max(0, expiresAt.getTime() - nowMs),
  };
}
