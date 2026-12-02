import { generateKeyPairSync } from 'crypto';
import { JwtStrategy } from './jwt.strategy';
import { JwtAuthGuard } from './jwt-auth.guard';
import { UnauthorizedAppError } from '../errors/app-error';

const { publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const strategy = new JwtStrategy({
  get: () => ({ accessTokenPublicKey: publicKey }),
} as never);

const membership = (role: string) => ({
  organizationId: 'org-1',
  clinicLocationId: null,
  departmentId: null,
  role: role as never,
});
const payload = (overrides: Record<string, unknown> = {}) =>
  ({
    sub: 'u1',
    email: 'u@example.com',
    displayName: 'U',
    portal: 'admin',
    memberships: [membership('doctor')],
    ...overrides,
  }) as never;

describe('JwtStrategy.validate', () => {
  it('builds a principal carrying the token portal', () => {
    expect(strategy.validate(payload())).toMatchObject({ userId: 'u1', portal: 'admin' });
  });

  it.each([
    ['no portal claim (legacy token)', { portal: undefined }],
    ['roles from the other portal', { portal: 'user' }],
  ])('rejects a token with %s as AUTH_TOKEN_INVALID', (_name, overrides) => {
    try {
      strategy.validate(payload(overrides));
      throw new Error('expected a rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(UnauthorizedAppError);
      expect((error as UnauthorizedAppError).getResponse()).toMatchObject({
        code: 'AUTH_TOKEN_INVALID',
      });
    }
  });

  it('keeps the specific code when the guard receives that rejection', () => {
    const guard = new JwtAuthGuard({} as never);
    const rejection = new UnauthorizedAppError('AUTH_TOKEN_INVALID', 'x');
    expect(() => guard.handleRequest(rejection, false)).toThrow(rejection);
  });
});
