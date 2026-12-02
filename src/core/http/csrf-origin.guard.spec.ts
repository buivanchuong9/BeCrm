import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { CsrfOriginGuard } from './csrf-origin.guard';
import { PortalOriginService } from '../security/portal-origin.service';

function contextFor(request: Partial<Request>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => undefined,
      getNext: () => undefined,
    }),
  } as unknown as ExecutionContext;
}

describe('CsrfOriginGuard', () => {
  const userOrigin = 'https://user.example';
  const adminOrigin = 'https://admin.example';
  const config = {
    get: (key: string) => {
      if (key === 'portalOrigins') return { user: userOrigin, admin: adminOrigin };
      if (key === 'auth') return { cookieSecure: true, cookieSameSite: 'strict' };
      throw new Error(`Unexpected config key: ${key}`);
    },
  };
  const guard = new CsrfOriginGuard(config as never, new PortalOriginService(config as never));

  const request = (method: string, cookies: Record<string, string>, origin?: string) =>
    ({
      method,
      cookies,
      header: (name: string) => (name === 'origin' ? origin : undefined),
    }) as unknown as Partial<Request>;

  it.each([
    ['user', '__Secure-refresh_token_user', userOrigin],
    ['admin', '__Secure-refresh_token_admin', adminOrigin],
  ])('allows an unsafe %s refresh-cookie request from a portal origin', (_p, cookie, origin) => {
    expect(guard.canActivate(contextFor(request('POST', { [cookie]: 'opaque' }, origin)))).toBe(
      true,
    );
  });

  it('rejects a cross-site unsafe request carrying a refresh cookie', () => {
    expect(() =>
      guard.canActivate(
        contextFor(
          request('DELETE', { '__Secure-refresh_token_user': 'opaque' }, 'https://attacker.example'),
        ),
      ),
    ).toThrow('Yêu cầu từ nguồn không được tin cậy đã bị từ chối.');
  });

  it('rejects an unsafe cookie request with no Origin at all', () => {
    expect(() =>
      guard.canActivate(contextFor(request('POST', { '__Secure-refresh_token_admin': 'opaque' }))),
    ).toThrow('Yêu cầu từ nguồn không được tin cậy đã bị từ chối.');
  });

  it('does not accept a look-alike origin', () => {
    expect(() =>
      guard.canActivate(
        contextFor(
          request('POST', { '__Secure-refresh_token_user': 'x' }, `${userOrigin}.attacker.example`),
        ),
      ),
    ).toThrow();
  });

  it('allows public unsafe requests that carry no refresh cookie', () => {
    expect(guard.canActivate(contextFor(request('POST', {})))).toBe(true);
  });

  it('ignores the legacy un-prefixed cookie name', () => {
    expect(guard.canActivate(contextFor(request('POST', { refresh_token: 'x' })))).toBe(true);
  });
});
