import { validateEnv } from './env.validation';

const requiredEnvironment = {
  PORT: '3000',
  FRONTEND_ORIGINS: 'https://user.example,https://admin.example',
  PORTAL_USER_ORIGIN: 'https://user.example',
  PORTAL_ADMIN_ORIGIN: 'https://admin.example',
  APP_PUBLIC_URL: 'https://dermahealth.fitdnu.id.vn',
  DATABASE_URL: 'postgresql://app:secret@postgres:5432/dermahealth',
  REDIS_URL: 'redis://redis:6379',
  ACCESS_TOKEN_PRIVATE_KEY: 'private-key',
  ACCESS_TOKEN_PUBLIC_KEY: 'public-key',
  PASSWORD_PEPPER: 'pepper',
  FIELD_ENCRYPTION_KEY: 'field-key',
};

describe('production cookie environment', () => {
  it('requires SameSite=Strict', () => {
    expect(() =>
      validateEnv({
        ...requiredEnvironment,
        NODE_ENV: 'production',
        COOKIE_SECURE: 'true',
        COOKIE_SAME_SITE: 'lax',
      }),
    ).toThrow('COOKIE_SAME_SITE must be strict in production');
  });

  it('accepts a Secure, SameSite=Strict production cookie', () => {
    expect(
      validateEnv({
        ...requiredEnvironment,
        NODE_ENV: 'production',
        COOKIE_SECURE: 'true',
        COOKIE_SAME_SITE: 'strict',
      }).COOKIE_SAME_SITE,
    ).toBe('strict');
  });
});

describe('portal origin environment', () => {
  const build = (overrides: Record<string, string | undefined>) =>
    validateEnv({ ...requiredEnvironment, NODE_ENV: 'production', COOKIE_SECURE: 'true', COOKIE_SAME_SITE: 'strict', ...overrides });

  it('accepts two distinct https origins that are both in FRONTEND_ORIGINS', () => {
    expect(build({}).PORTAL_ADMIN_ORIGIN).toBe('https://admin.example');
  });

  it.each(['PORTAL_USER_ORIGIN', 'PORTAL_ADMIN_ORIGIN'])('fails fast when %s is missing', (key) => {
    expect(() => build({ [key]: undefined })).toThrow(key);
  });

  it('rejects identical portal origins', () => {
    expect(() =>
      build({ PORTAL_ADMIN_ORIGIN: 'https://user.example' }),
    ).toThrow('must differ');
  });

  it('rejects a portal origin that is not in FRONTEND_ORIGINS', () => {
    expect(() => build({ FRONTEND_ORIGINS: 'https://user.example' })).toThrow(
      'PORTAL_ADMIN_ORIGIN must also be listed in FRONTEND_ORIGINS',
    );
  });

  it('rejects a non-https portal origin in production', () => {
    expect(() =>
      build({
        FRONTEND_ORIGINS: 'https://user.example,http://admin.example',
        PORTAL_ADMIN_ORIGIN: 'http://admin.example',
      }),
    ).toThrow('must use HTTPS');
  });

  it('rejects a portal origin with a path or trailing slash', () => {
    expect(() => build({ PORTAL_USER_ORIGIN: 'https://user.example/' })).toThrow('origins only');
  });

  it('rejects COOKIE_DOMAIN because refresh cookies must be host-only', () => {
    expect(() => build({ COOKIE_DOMAIN: 'example' })).toThrow('COOKIE_DOMAIN must not be set');
  });
});
