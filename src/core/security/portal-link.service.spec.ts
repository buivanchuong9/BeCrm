import { UserRole } from '@prisma/client';
import { PortalLinkService } from './portal-link.service';

function service(origins = { user: 'https://user.example', admin: 'https://admin.example/' }) {
  const config = { get: jest.fn(() => origins) };
  return new PortalLinkService(config as never);
}

describe('PortalLinkService', () => {
  it('points staff links at the admin origin', () => {
    expect(service().forRoles([UserRole.doctor], '/activate-account', 'tok')).toBe(
      'https://admin.example/activate-account?token=tok',
    );
  });

  it('points patient links at the user origin', () => {
    expect(service().forRoles([UserRole.patient], '/reset-password', 'tok')).toBe(
      'https://user.example/reset-password?token=tok',
    );
  });

  it('encodes the token and never double-slashes the origin', () => {
    const url = service().forRoles([UserRole.nurse], '/reset-password', 'a+b/c=');
    expect(url).toBe('https://admin.example/reset-password?token=a%2Bb%2Fc%3D');
  });

  it('refuses to build a link when no role maps to a portal', () => {
    expect(() => service().forRoles([], '/reset-password', 'tok')).toThrow();
  });
});
