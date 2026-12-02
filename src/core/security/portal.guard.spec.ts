import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from './public.decorator';
import { PORTAL_KEY } from './portal.decorator';
import { PortalGuard } from './portal.guard';
import { PortalOriginService } from './portal-origin.service';
import { PortalId } from './portals';

const config = {
  get: () => ({ user: 'https://user.example', admin: 'https://admin.example' }),
};

function setup(metadata: { portals?: PortalId[]; isPublic?: boolean }) {
  const reflector = {
    getAllAndOverride: (key: string) =>
      key === PORTAL_KEY ? metadata.portals : key === IS_PUBLIC_KEY ? metadata.isPublic : undefined,
  } as unknown as Reflector;
  return new PortalGuard(reflector, new PortalOriginService(config as never));
}

function contextFor(method: string, portal: PortalId, origin?: string): ExecutionContext {
  const request = {
    method,
    user: { portal },
    header: (name: string) => (name === 'origin' ? origin : undefined),
  };
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return (error as { getResponse(): { code: string } }).getResponse().code;
  }
  return null;
};

describe('PortalGuard', () => {
  it('lets public routes through without looking at the token', () => {
    expect(setup({ isPublic: true }).canActivate(contextFor('POST', 'user'))).toBe(true);
  });

  it('denies a route that declares no portal (fail closed)', () => {
    expect(code(() => setup({}).canActivate(contextFor('GET', 'admin')))).toBe('PORTAL_MISMATCH');
    expect(code(() => setup({ portals: [] }).canActivate(contextFor('GET', 'admin')))).toBe(
      'PORTAL_MISMATCH',
    );
  });

  it('denies a user-portal token on an admin-only route and vice versa', () => {
    expect(
      code(() => setup({ portals: ['admin'] }).canActivate(contextFor('GET', 'user'))),
    ).toBe('PORTAL_MISMATCH');
    expect(
      code(() => setup({ portals: ['user'] }).canActivate(contextFor('GET', 'admin'))),
    ).toBe('PORTAL_MISMATCH');
  });

  it('allows a token whose portal is declared', () => {
    expect(setup({ portals: ['user', 'admin'] }).canActivate(contextFor('GET', 'user'))).toBe(true);
  });

  it('does not check Origin on GET: the claim decides', () => {
    expect(
      setup({ portals: ['admin'] }).canActivate(contextFor('GET', 'admin', 'https://user.example')),
    ).toBe(true);
    expect(setup({ portals: ['admin'] }).canActivate(contextFor('GET', 'admin'))).toBe(true);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'requires %s requests to come from the token portal origin',
    (method) => {
      const guard = setup({ portals: ['user', 'admin'] });
      expect(guard.canActivate(contextFor(method, 'admin', 'https://admin.example'))).toBe(true);
      expect(code(() => guard.canActivate(contextFor(method, 'admin', 'https://user.example')))).toBe(
        'PORTAL_MISMATCH',
      );
      expect(code(() => guard.canActivate(contextFor(method, 'admin')))).toBe('PORTAL_MISMATCH');
      expect(
        code(() => guard.canActivate(contextFor(method, 'admin', 'https://evil.example'))),
      ).toBe('PORTAL_MISMATCH');
    },
  );
});
