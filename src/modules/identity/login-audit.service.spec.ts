import { LoginAuditService } from './login-audit.service';

const PEPPER = 'test-pepper-value';
const config = { get: () => ({ passwordPepper: PEPPER }) };

describe('LoginAuditService', () => {
  let audit: { write: jest.Mock };
  let service: LoginAuditService;

  beforeEach(() => {
    audit = { write: jest.fn(async () => null) };
    service = new LoginAuditService(audit as never, config as never);
  });

  const record = (overrides: Record<string, unknown> = {}) =>
    service.record({
      portal: 'admin',
      userId: null,
      email: 'Secret.Person@Example.com',
      category: 'unknown_account',
      context: { ip: '203.0.113.7', userAgent: 'jest', requestId: 'req-1' },
      ...overrides,
    } as never);

  it('records the portal, a coarse category and request metadata for a failure', async () => {
    await record();
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.login.failed',
        result: 'denied',
        reason: 'unknown_account',
        severity: 'warning',
        ip: '203.0.113.7',
        requestId: 'req-1',
        afterRedacted: expect.objectContaining({ portal: 'admin' }),
      }),
    );
  });

  it('records a success under the success action', async () => {
    await record({ category: 'success', userId: 'user-1' });
    expect(audit.write).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'auth.login.success', result: 'success', actorId: 'user-1' }),
    );
  });

  it('never stores the raw email, only a stable keyed reference', async () => {
    await record();
    await record({ email: 'secret.person@example.com' });

    const [first, second] = audit.write.mock.calls.map(([event]) => event);
    const serialised = JSON.stringify(audit.write.mock.calls);
    expect(serialised.toLowerCase()).not.toContain('secret.person');
    expect(serialised).not.toContain('example.com');
    expect(first.afterRedacted.accountRef).toMatch(/^[0-9a-f]{16}$/);
    expect(first.afterRedacted.accountRef).toBe(second.afterRedacted.accountRef);
  });

  it('does not leak the signing pepper into the event', async () => {
    await record();
    expect(JSON.stringify(audit.write.mock.calls)).not.toContain(PEPPER);
  });
});
