import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { assertCanBook } from './appointment-policies';

const principal = (...roles: string[]): AuthenticatedPrincipal => ({
  userId: 'u1',
  email: 'u@example.com',
  displayName: 'U',
  portal: roles.includes('patient') ? 'user' : 'admin',
  memberships: roles.map((role) => ({
    organizationId: 'org-1',
    clinicLocationId: null,
    departmentId: null,
    role: role as never,
  })),
});

describe('assertCanBook', () => {
  it.each([['patient'], ['receptionist']])('allows %s (unchanged)', (role) => {
    expect(() => assertCanBook(principal(role))).not.toThrow();
  });

  it.each([['super_administrator'], ['doctor'], ['medical_administrator'], ['nurse']])(
    'refuses %s: booking creates an encounter and reception books on behalf of patients',
    (role) => {
      expect(() => assertCanBook(principal(role))).toThrow();
    },
  );
});
