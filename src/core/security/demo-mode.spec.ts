import 'reflect-metadata';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of, firstValueFrom } from 'rxjs';
import { ClinicalWriteGuard } from './clinical-write.guard';
import { CLINICAL_WRITE_KEY } from './clinical-write.decorator';
import { applyDemoAccess, hasDemoFullAccess, membershipsForSession } from './demo-mode';
import { principalFromClaims } from './principal';
import { DemoModeAuditInterceptor } from './demo-mode-audit.interceptor';

const EMAIL = 'owner@example.com';
const on = { superAdminFullAccess: true, superAdminEmail: EMAIL };
const off = { superAdminFullAccess: false, superAdminEmail: EMAIL };

const principal = (over: Record<string, unknown> = {}): any => ({
  userId: 'u1',
  email: EMAIL,
  displayName: 'O',
  portal: 'admin',
  memberships: [
    { organizationId: 'org-1', clinicLocationId: null, departmentId: null, role: 'super_administrator' },
  ],
  ...over,
});

function clinicalWriteAllowed(user: unknown) {
  const handler = () => undefined;
  Reflect.defineMetadata(CLINICAL_WRITE_KEY, true, handler);
  const context = {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ method: 'POST', user }) }),
  } as unknown as ExecutionContext;
  return new ClinicalWriteGuard(new Reflector()).canActivate(context);
}

describe('demo full access', () => {
  it('flag off: the principal is untouched and clinical writes stay denied', () => {
    const result = applyDemoAccess(principal(), off);
    expect(result).toEqual(principal());
    expect(() => clinicalWriteAllowed(result)).toThrow();
  });

  it('flag on: the configured super administrator gets staff roles on the admin portal', () => {
    const result = applyDemoAccess(principal({ email: 'Owner@Example.com' }), on);
    expect(hasDemoFullAccess(result)).toBe(true);
    const roles = result.memberships.map((m) => m.role);
    expect(roles).toEqual(expect.arrayContaining(['doctor', 'nurse', 'receptionist']));
    expect(roles).not.toContain('patient');
    expect(result.memberships.every((m) => m.organizationId === 'org-1')).toBe(true);
    expect(clinicalWriteAllowed(result)).toBe(true);
  });

  it.each([
    ['another super administrator', principal({ email: 'other@example.com' })],
    [
      'an account that is not super_administrator',
      principal({
        memberships: [{ organizationId: 'org-1', clinicLocationId: null, departmentId: null, role: 'nurse' }],
      }),
    ],
  ])('flag on gives nothing to %s', (_name, input) => {
    expect(applyDemoAccess(input, on)).toBe(input);
  });

  it('flag on: the same account has full access on the user portal too', () => {
    const result = applyDemoAccess(principal({ portal: 'user' }), on);
    expect(hasDemoFullAccess(result)).toBe(true);
  });

  it('keeps all roles of the demo account on either portal, and filters everyone else', () => {
    const roles = [{ role: 'super_administrator' as const }];
    expect(membershipsForSession(roles, 'user', EMAIL, on)).toEqual(roles);
    expect(membershipsForSession(roles, 'user', 'other@example.com', on)).toEqual([]);
    expect(membershipsForSession(roles, 'user', EMAIL, off)).toEqual([]);
  });

  it('accepts a user-portal token with staff roles only for the demo account', () => {
    const claims: any = {
      sub: 'u1',
      email: EMAIL,
      displayName: 'O',
      portal: 'user',
      memberships: principal().memberships,
    };
    expect(principalFromClaims(claims, on)).not.toBeNull();
    expect(principalFromClaims(claims, off)).toBeNull();
    expect(principalFromClaims({ ...claims, email: 'other@example.com' }, on)).toBeNull();
  });

  it('audits a demo write before it runs, and not reads or ordinary users', async () => {
    const audit: any = { write: jest.fn(async () => null) };
    const interceptor = new DemoModeAuditInterceptor(audit, { get: () => on } as never);
    const run = (user: unknown, method: string) =>
      firstValueFrom(
        interceptor.intercept(
          {
            switchToHttp: () => ({
              getRequest: () => ({ method, user, path: '/x', params: {}, header: () => 'ua' }),
            }),
          } as never,
          { handle: () => of('ok') },
        ),
      );
    await run(applyDemoAccess(principal(), on), 'GET');
    await run(principal(), 'POST');
    expect(audit.write).not.toHaveBeenCalled();
    await run(applyDemoAccess(principal(), on), 'POST');
    expect(audit.write.mock.calls[0][0]).toMatchObject({
      action: 'demo_mode.super_admin_write',
      afterRedacted: { demoMode: true },
    });
    audit.write.mockRejectedValueOnce(new Error('down'));
    await expect(run(applyDemoAccess(principal(), on), 'POST')).rejects.toThrow('down');
  });
});
