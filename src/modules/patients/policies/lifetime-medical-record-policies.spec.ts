import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import {
  assertCanEditLifetimeRecord,
  assertCanViewLifetimeRecord,
} from './lifetime-medical-record-policies';

const principal = (userId: string, ...roles: string[]): AuthenticatedPrincipal => ({
  userId,
  email: `${userId}@example.com`,
  displayName: userId,
  portal: 'admin',
  memberships: roles.map((role) => ({
    organizationId: 'org-1',
    clinicLocationId: null,
    departmentId: null,
    role: role as never,
  })),
});
const patient = { userId: 'patient-user', organizationId: 'org-1' };

describe('lifetime medical record policies', () => {
  it('lets a platform administrator read but never edit', () => {
    const superAdmin = principal('super', 'super_administrator');
    expect(() => assertCanViewLifetimeRecord(superAdmin, patient, false)).not.toThrow();
    expect(() => assertCanEditLifetimeRecord(superAdmin, patient, false)).toThrow();
  });

  it('does not let a super_administrator who also holds doctor skip the care relationship', () => {
    expect(() =>
      assertCanEditLifetimeRecord(principal('d', 'super_administrator', 'doctor'), patient, false),
    ).toThrow();
  });

  it.each([
    ['the patient', principal('patient-user', 'patient'), false],
    ['a medical administrator of the organization', principal('m', 'medical_administrator'), false],
    ['a doctor with an active relationship', principal('d', 'doctor'), true],
  ])('keeps allowing %s to edit (unchanged)', (_label, user, relationship) => {
    expect(() => assertCanEditLifetimeRecord(user, patient, relationship)).not.toThrow();
    expect(() => assertCanViewLifetimeRecord(user, patient, relationship)).not.toThrow();
  });

  it.each([
    ['a receptionist', principal('r', 'receptionist'), false],
    ['a doctor without a relationship', principal('d', 'doctor'), false],
  ])('still refuses %s', (_label, user, relationship) => {
    expect(() => assertCanEditLifetimeRecord(user, patient, relationship)).toThrow();
    expect(() => assertCanViewLifetimeRecord(user, patient, relationship)).toThrow();
  });
});
