import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { assertNotSelfApproval } from './ai-entitlements.service';

describe('AI request approval', () => {
  const admin = { userId: 'admin' } as AuthenticatedPrincipal;

  it('refuses approving what one asked for, or what benefits oneself', () => {
    expect(() => assertNotSelfApproval(admin, 'approved', 'admin', 'someone')).toThrow();
    expect(() => assertNotSelfApproval(admin, 'approved', 'someone', 'admin')).toThrow();
  });

  it('lets another person approve, and anyone withdraw their own', () => {
    expect(() => assertNotSelfApproval(admin, 'approved', 'patient', 'patient')).not.toThrow();
    expect(() => assertNotSelfApproval(admin, 'rejected', 'admin', 'admin')).not.toThrow();
  });
});
