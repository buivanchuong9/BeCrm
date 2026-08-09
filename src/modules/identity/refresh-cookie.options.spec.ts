import {
  REFRESH_COOKIE_PATH,
  refreshCookieSecurityOptions,
  refreshCookieSetOptions,
} from './refresh-cookie.options';

describe('refresh cookie options', () => {
  const productionPolicy = {
    cookieDomain: undefined,
    cookieSecure: true,
    cookieSameSite: 'strict' as const,
  };

  it('sets all production security attributes and a bounded lifetime', () => {
    const now = Date.UTC(2026, 7, 9, 0, 0, 0);
    const expiresAt = new Date(now + 60_000);

    expect(refreshCookieSetOptions(productionPolicy, expiresAt, now)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      domain: undefined,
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
      domain: undefined,
      path: REFRESH_COOKIE_PATH,
      priority: 'high',
    });
  });
});
