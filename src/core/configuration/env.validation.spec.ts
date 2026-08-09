import { validateEnv } from './env.validation';

const requiredEnvironment = {
  PORT: '3000',
  FRONTEND_ORIGINS: 'https://dermahealth.fitdnu.id.vn',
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
