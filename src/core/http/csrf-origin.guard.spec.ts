import type { ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { CsrfOriginGuard } from './csrf-origin.guard';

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
  const frontendOrigin = 'https://dermahealth.fitdnu.id.vn';
  const config = {
    get: (key: string) => {
      if (key === 'frontendOrigins') return [frontendOrigin];
      if (key === 'isProduction') return true;
      throw new Error(`Unexpected config key: ${key}`);
    },
  };
  const guard = new CsrfOriginGuard(config as never);

  it('allows an unsafe refresh-cookie request only from the configured origin', () => {
    const request = {
      method: 'POST',
      cookies: { refresh_token: 'opaque-token' },
      header: (name: string) => (name === 'origin' ? frontendOrigin : undefined),
    };

    expect(guard.canActivate(contextFor(request as Partial<Request>))).toBe(true);
  });

  it('rejects a cross-site unsafe request carrying the refresh cookie', () => {
    const request = {
      method: 'DELETE',
      cookies: { refresh_token: 'opaque-token' },
      header: (name: string) =>
        name === 'origin' ? 'https://attacker.example' : undefined,
    };

    expect(() => guard.canActivate(contextFor(request as Partial<Request>))).toThrow(
      'Cross-site cookie-authenticated request was rejected.',
    );
  });

  it('allows public unsafe requests that carry no refresh cookie', () => {
    const request = {
      method: 'POST',
      cookies: {},
      header: () => undefined,
    };

    expect(guard.canActivate(contextFor(request as Partial<Request>))).toBe(true);
  });
});
