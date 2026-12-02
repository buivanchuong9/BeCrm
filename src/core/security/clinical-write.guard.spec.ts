import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthenticatedPrincipal } from './auth.types';
import { CLINICAL_WRITE_KEY } from './clinical-write.decorator';
import { ClinicalWriteGuard, isPlatformOnly } from './clinical-write.guard';

const principal = (...roles: string[]): AuthenticatedPrincipal => ({
  userId: 'u1',
  email: 'u@example.com',
  displayName: 'U',
  portal: 'admin',
  memberships: roles.map((role) => ({
    organizationId: 'org-1',
    clinicLocationId: null,
    departmentId: null,
    role: role as never,
  })),
});

function run(opts: { marked: boolean; method: string; user?: AuthenticatedPrincipal }) {
  const reflector = {
    getAllAndOverride: (key: string) => (key === CLINICAL_WRITE_KEY ? opts.marked : undefined),
  } as unknown as Reflector;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ method: opts.method, user: opts.user }) }),
  } as unknown as ExecutionContext;
  return new ClinicalWriteGuard(reflector).canActivate(context);
}

describe('ClinicalWriteGuard', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'refuses a super_administrator-only principal on a clinical %s',
    (method) => {
      expect(() => run({ marked: true, method, user: principal('super_administrator') })).toThrow(
        'chỉ được xem dữ liệu lâm sàng',
      );
    },
  );

  it('lets the same principal read', () => {
    expect(run({ marked: true, method: 'GET', user: principal('super_administrator') })).toBe(true);
  });

  it('does not touch routes that are not marked clinical', () => {
    expect(run({ marked: false, method: 'POST', user: principal('super_administrator') })).toBe(true);
  });

  it.each([['doctor'], ['receptionist'], ['super_administrator', 'doctor']])(
    'lets a principal holding %s through to that role\'s own policies',
    (...roles) => {
      expect(run({ marked: true, method: 'POST', user: principal(...roles) })).toBe(true);
    },
  );

  it('treats an empty role set as not platform-only', () => {
    expect(isPlatformOnly(principal())).toBe(false);
  });
});
