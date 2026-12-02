import { refreshCookieName } from '../../core/security/portal-cookies';
import {
  REFRESH_COOKIE_PATH,
  refreshCookieSecurityOptions,
  refreshCookieSetOptions,
} from './refresh-cookie.options';

describe('refresh cookie options', () => {
  const productionPolicy = { cookieSecure: true, cookieSameSite: 'strict' as const };
  const developmentPolicy = { cookieSecure: false, cookieSameSite: 'lax' as const };

  it('sets all production security attributes and a bounded lifetime', () => {
    const now = Date.UTC(2026, 7, 9, 0, 0, 0);
    const expiresAt = new Date(now + 60_000);

    expect(refreshCookieSetOptions(productionPolicy, expiresAt, now)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
      priority: 'high',
      expires: expiresAt,
      maxAge: 60_000,
    });
  });

  it('uses the same security scope when clearing the cookie', () => {
    expect(refreshCookieSecurityOptions(productionPolicy)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: REFRESH_COOKIE_PATH,
      priority: 'high',
    });
  });

  it('never sets a Domain attribute, so the cookie stays host-only', () => {
    expect(refreshCookieSecurityOptions(productionPolicy)).not.toHaveProperty('domain');
    expect(
      refreshCookieSetOptions(developmentPolicy, new Date(), Date.now()),
    ).not.toHaveProperty('domain');
  });

  it('uses a different cookie name per portal', () => {
    expect(refreshCookieName('user', developmentPolicy)).toBe('refresh_token_user');
    expect(refreshCookieName('admin', developmentPolicy)).toBe('refresh_token_admin');
  });

  it('adds the __Secure- prefix only on Secure cookies', () => {
    expect(refreshCookieName('user', productionPolicy)).toBe('__Secure-refresh_token_user');
    expect(refreshCookieName('admin', productionPolicy)).toBe('__Secure-refresh_token_admin');
  });
});
