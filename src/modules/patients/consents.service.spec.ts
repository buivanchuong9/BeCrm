import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ConsentsRepository } from './consents.repository';
import { ConsentsService } from './consents.service';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a loose stand-in for the row
type Row = Record<string, any>;

/** One consent row in memory; the real repository runs on top of it. */
function setup() {
  let row: Row | null = null;
  const events: Array<{ action: string; policyVersion: string }> = [];
  const audits: string[] = [];
  const deliveryKeys: string[] = [];

  const tx = {
    $executeRaw: async () => 0,
    consent: {
      findUnique: async () => row && { ...row },
      findUniqueOrThrow: async () => ({ ...row! }),
      upsert: async ({ create, update }: { create: Row; update: Row }) => {
        row = row
          ? { ...row, ...update, version: row.version + 1 }
          : { id: 'c1', version: 1, withdrawnAt: null, ...create };
        return { ...row };
      },
      updateMany: async ({ where, data }: { where: Row; data: Row }) => {
        if (row?.version !== where.version) return { count: 0 };
        row = { ...row, ...data, version: where.version + 1 };
        return { count: 1 };
      },
    },
    consentEvent: {
      create: async ({ data }: { data: { action: string; policyVersion: string } }) =>
        events.push(data),
    },
  };
  const prisma = { ...tx, $transaction: (run: (client: unknown) => unknown) => run(tx) };
  const service = new ConsentsService(
    prisma as never,
    { loadVisible: async () => ({ userId: 'u1', organizationId: 'o1' }) } as never,
    new ConsentsRepository(prisma as never),
    { write: async (input: { action: string }) => audits.push(input.action) } as never,
    {
      write: async (_tx: unknown, input: { deliveryKey: string }) =>
        deliveryKeys.push(input.deliveryKey),
    } as never,
  );
  const principal = { userId: 'u1' } as AuthenticatedPrincipal;
  const grant = (policyVersion = 'v1') =>
    service.grant(principal, 'p1', { type: 'telemedicine', policyVersion }, {});
  const withdraw = (version: number) =>
    service.withdraw(principal, 'p1', { type: 'telemedicine', version, reason: 'x' }, {});
  const written = () => [events.length, audits.length, deliveryKeys.length];
  return { grant, withdraw, written, events, deliveryKeys };
}

describe('ConsentsService grant and withdraw', () => {
  it('records a first grant once', async () => {
    const { grant, written } = setup();
    expect((await grant()).data).toMatchObject({ granted: true, version: 1 });
    expect(written()).toEqual([1, 1, 1]);
  });

  it('writes nothing when what is granted is granted again', async () => {
    const { grant, written } = setup();
    const first = (await grant()).data;
    const again = (await grant()).data;
    expect(again).toEqual(first);
    expect(written()).toEqual([1, 1, 1]);
  });

  it('treats a new policy version as a real change', async () => {
    const { grant, written } = setup();
    await grant('v1');
    expect((await grant('v2')).data).toMatchObject({ policyVersion: 'v2', version: 2 });
    expect(written()).toEqual([2, 2, 2]);
  });

  it('records a withdrawal once and keeps its time when repeated', async () => {
    const { grant, withdraw, written } = setup();
    await grant();
    const first = (await withdraw(1)).data;
    expect(first).toMatchObject({ granted: false, version: 2 });
    // A retry still carries the version it first saw.
    expect((await withdraw(1)).data).toEqual(first);
    expect((await withdraw(2)).data).toEqual(first);
    expect(written()).toEqual([2, 2, 2]);
  });

  it('still refuses a stale version while the consent is granted', async () => {
    const { grant, withdraw, written } = setup();
    await grant('v1');
    await grant('v2');
    await expect(withdraw(1)).rejects.toMatchObject({ code: 'OPTIMISTIC_LOCK_FAILED' });
    expect(written()).toEqual([2, 2, 2]);
  });

  it('re-grants after a withdrawal and keeps the whole history', async () => {
    const { grant, withdraw, events, deliveryKeys } = setup();
    await grant();
    await withdraw(1);
    expect((await grant()).data).toMatchObject({ granted: true, withdrawnAt: null, version: 3 });
    await withdraw(3);
    expect(events.map((e) => e.action)).toEqual(['granted', 'withdrawn', 'granted', 'withdrawn']);
    // The outbox refuses a repeated key, so every real change needs its own.
    expect(new Set(deliveryKeys).size).toBe(4);
  });
});
