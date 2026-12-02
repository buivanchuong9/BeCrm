import { PortalId } from './portals';

export interface RefreshCookiePolicy {
  cookieSecure: boolean;
  cookieSameSite: 'lax' | 'strict' | 'none';
}

const REFRESH_COOKIE_BASE_NAME = 'refresh_token';
/** Only valid on a Secure cookie, which production always uses. */
const SECURE_COOKIE_PREFIX = '__Secure-';

/** One refresh-cookie name per portal, built here and nowhere else. */
export function refreshCookieName(portal: PortalId, policy: RefreshCookiePolicy): string {
  const prefix = policy.cookieSecure ? SECURE_COOKIE_PREFIX : '';
  return `${prefix}${REFRESH_COOKIE_BASE_NAME}_${portal}`;
}
