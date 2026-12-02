import { generateKeyPairSync } from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { TokenService } from './token.service';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});
const config = {
  get: () => ({
    accessTokenPrivateKey: privateKey,
    accessTokenPublicKey: publicKey,
    accessTokenTtl: '10m',
    refreshTokenTtl: '30d',
    refreshTokenTtlNotRemembered: '24h',
  }),
};
const jwt = new JwtService({});
const service = new TokenService(jwt, config as never);
const membership = (role: string) => ({
  organizationId: 'org-1',
  clinicLocationId: null,
  departmentId: null,
  role: role as never,
});

describe('TokenService portal claim', () => {
  it('signs the portal into the access token', () => {
    const { token } = service.signAccessToken('u1', 'u@example.com', 'U', 'admin', [
      membership('doctor'),
    ]);
    expect(jwt.decode(token)).toMatchObject({ sub: 'u1', portal: 'admin' });
    expect(service.verifyAccessToken(token)).toMatchObject({ userId: 'u1', portal: 'admin' });
  });

  it('rejects a validly signed legacy token that has no portal claim', () => {
    const legacy = jwt.sign(
      { email: 'u@example.com', displayName: 'U', memberships: [membership('doctor')] },
      { subject: 'u1', algorithm: 'RS256', privateKey, expiresIn: '10m' } as never,
    );
    expect(service.verifyAccessToken(legacy)).toBeNull();
  });

  it('rejects a validly signed token whose roles do not belong to its portal', () => {
    const { token } = service.signAccessToken('u1', 'u@example.com', 'U', 'user', [
      membership('doctor'),
    ]);
    expect(service.verifyAccessToken(token)).toBeNull();
  });
});
