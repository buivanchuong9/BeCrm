import type { CookieOptions } from 'express';

export interface RefreshCookiePolicy {
  cookieDomain?: string;
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
}

export const REFRESH_COOKIE_NAME = 'refresh_token';
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

/** Security attributes must be identical when setting and clearing the
 * refresh cookie. Otherwise browsers may retain a scoped cookie while the
 * response appears to have cleared a different one. */
export function refreshCookieSecurityOptions(policy: RefreshCookiePolicy): CookieOptions {
  return {
    httpOnly: true,
    secure: policy.cookieSecure,
    sameSite: policy.cookieSameSite,
    domain: policy.cookieDomain,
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
