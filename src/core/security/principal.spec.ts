import { AccessTokenClaims } from './auth.types';
import { principalFromClaims } from './principal';

const membership = (role: string) => ({
  organizationId: 'org-1',
  clinicLocationId: null,
  departmentId: null,
  role: role as never,
});

const claims = (overrides: Partial<AccessTokenClaims> = {}): AccessTokenClaims => ({
  sub: 'user-1',
  email: 'u@example.com',
  displayName: 'U',
  portal: 'admin',
  memberships: [membership('doctor')],
  ...overrides,
});

describe('principalFromClaims', () => {
  it('accepts a token whose roles all belong to its portal', () => {
    expect(principalFromClaims(claims())).toMatchObject({ userId: 'user-1', portal: 'admin' });
    expect(
      principalFromClaims(claims({ portal: 'user', memberships: [membership('patient')] })),
    ).toMatchObject({ portal: 'user' });
  });

  it('rejects a legacy token that has no portal claim', () => {
    expect(principalFromClaims(claims({ portal: undefined as never }))).toBeNull();
  });

  it('rejects an unknown portal value', () => {
    expect(principalFromClaims(claims({ portal: 'root' as never }))).toBeNull();
  });

  it('rejects a staff role carried on a user-portal token', () => {
    expect(
      principalFromClaims(
        claims({ portal: 'user', memberships: [membership('patient'), membership('doctor')] }),
      ),
    ).toBeNull();
  });

  it('rejects a patient role carried on an admin-portal token', () => {
    expect(
      principalFromClaims(claims({ memberships: [membership('doctor'), membership('patient')] })),
    ).toBeNull();
  });

  it('rejects a token with no roles', () => {
    expect(principalFromClaims(claims({ memberships: [] }))).toBeNull();
  });
});
