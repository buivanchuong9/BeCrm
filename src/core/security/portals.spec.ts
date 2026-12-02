import { UserRole } from '@prisma/client';
import {
  PORTAL_ALLOWED_ROLES,
  PORTAL_IDS,
  filterMembershipsForPortal,
  isPortalId,
  portalAllowsRole,
  portalForRoles,
  resolvePortalFromOrigin,
} from './portals';

describe('portal <-> role mapping', () => {
  const allRoles = Object.values(UserRole);
  const user = PORTAL_ALLOWED_ROLES.user;
  const admin = PORTAL_ALLOWED_ROLES.admin;

  it('assigns every role in the schema to exactly one portal', () => {
    // Fails CI when a role is added to the Prisma enum without a portal decision.
    expect([...user, ...admin].sort()).toEqual([...allRoles].sort());
    expect(user.filter((role) => admin.includes(role))).toEqual([]);
  });

  it('only lets patients sign in to the user portal', () => {
    expect(user).toEqual(['patient']);
    expect(admin).not.toContain('patient');
  });

  it('lets every staff role sign in to the admin portal', () => {
    for (const role of allRoles.filter((r) => r !== 'patient')) {
      expect(portalAllowsRole('admin', role)).toBe(true);
      expect(portalAllowsRole('user', role)).toBe(false);
    }
  });

  it('keeps only the roles a portal allows', () => {
    const memberships = [
      { role: 'patient' as UserRole, organizationId: 'o' },
      { role: 'doctor' as UserRole, organizationId: 'o' },
    ];
    expect(filterMembershipsForPortal(memberships, 'user').map((m) => m.role)).toEqual(['patient']);
    expect(filterMembershipsForPortal(memberships, 'admin').map((m) => m.role)).toEqual(['doctor']);
  });

  it('recognises only known portal ids', () => {
    expect(PORTAL_IDS.every(isPortalId)).toBe(true);
    for (const bad of ['', 'ADMIN', 'staff', undefined, null, 1]) expect(isPortalId(bad)).toBe(false);
  });
});

describe('resolvePortalFromOrigin', () => {
  const origins = { user: 'https://user.example', admin: 'https://admin.example' };

  it('maps each configured origin to its portal', () => {
    expect(resolvePortalFromOrigin('https://user.example', origins)).toBe('user');
    expect(resolvePortalFromOrigin('https://admin.example', origins)).toBe('admin');
  });

  it.each([
    undefined,
    '',
    'null',
    'https://USER.example',
    'https://user.example/',
    'https://user.example.attacker.example',
    'https://attacker.example/https://user.example',
    'http://user.example',
    'https://user.example:8443',
  ])('rejects %p', (origin) => {
    expect(resolvePortalFromOrigin(origin, origins)).toBeNull();
  });
});

describe('portalForRoles', () => {
  it('sends every staff role to the admin portal', () => {
    for (const role of Object.values(UserRole).filter((r) => r !== UserRole.patient)) {
      expect(portalForRoles([role])).toBe('admin');
    }
  });

  it('sends a patient-only account to the user portal', () => {
    expect(portalForRoles([UserRole.patient])).toBe('user');
  });

  it('prefers admin for an account that is both patient and staff', () => {
    expect(portalForRoles([UserRole.patient, UserRole.doctor])).toBe('admin');
  });

  it('returns null when there is no role, so callers fail closed', () => {
    expect(portalForRoles([])).toBeNull();
  });
});
