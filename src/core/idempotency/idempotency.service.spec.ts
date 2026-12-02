import 'reflect-metadata';
import { Prisma } from '@prisma/client';
import { IdempotencyService } from './idempotency.service';

const TTL = 60_000;
const input = {
  principalId: 'u1',
  principalScope: 'user' as const,
  route: 'POST /x',
  idempotencyKey: 'k',
  requestBody: { a: 1 },
};

function build() {
  let record: any = null;
  const prisma: any = {
    idempotencyRecord: {
      findUnique: jest.fn(async () => (record ? { ...record } : null)),
      create: jest.fn(async ({ data }: any) => {
        if (record) {
          throw new Prisma.PrismaClientKnownRequestError('dup', {
            code: 'P2002',
            clientVersion: 't',
          });
        }
        return (record = { id: 'r1', updatedAt: new Date(), ...data });
      }),
      update: jest.fn(async ({ data }: any) => Object.assign(record, data, { updatedAt: new Date() })),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if ((where.status && record.status !== where.status) || +record.updatedAt !== +where.updatedAt) {
          return { count: 0 };
        }
        Object.assign(record, data);
        return { count: 1 };
      }),
    },
  };
  const service = new IdempotencyService(prisma, {
    get: () => ({ inProgressTtlMs: TTL, ttlMs: 10 * TTL, clinicalTtlMs: 100 * TTL }),
  } as never);
  prisma.idempotencyRecord.deleteMany = jest.fn(async () => ({ count: 3 }));
  return {
    service,
    prisma,
    age: (ms: number) => (record.updatedAt = new Date(Date.now() - ms)),
    expire: () => (record.expiresAt = new Date(Date.now() - 1)),
    stored: () => record,
  };
}

const inProgress = { status: 409, response: { code: 'IDEMPOTENCY_IN_PROGRESS' } };

describe('IdempotencyService concurrency', () => {
  it('refuses a duplicate while the first request is still running', async () => {
    const { service } = build();
    await service.begin(input);
    await expect(service.begin(input)).rejects.toMatchObject(inProgress);
  });

  it('refuses the loser when two requests insert at the same moment', async () => {
    const { service, prisma } = build();
    await service.begin(input);
    prisma.idempotencyRecord.findUnique.mockResolvedValueOnce(null);
    await expect(service.begin(input)).rejects.toMatchObject(inProgress);
  });

  it('lets one request take over an expired in_progress record, and only one', async () => {
    const { service, prisma, age } = build();
    await service.begin(input);
    age(TTL + 1);
    const stale = await prisma.idempotencyRecord.findUnique();
    await expect(service.begin(input)).resolves.toEqual({ kind: 'proceed', recordId: 'r1' });
    // A second retry that had read the same stale row loses the claim.
    prisma.idempotencyRecord.findUnique.mockResolvedValueOnce(stale);
    await expect(service.begin(input)).rejects.toMatchObject(inProgress);
  });

  it('releases the key when the request failed', async () => {
    const { service } = build();
    await service.begin(input);
    await service.fail('r1');
    await expect(service.begin(input)).resolves.toEqual({ kind: 'proceed', recordId: 'r1' });
    await expect(service.begin(input)).rejects.toMatchObject(inProgress);
  });
});

describe('IdempotencyService expiry', () => {
  it('replays a completed record until it expires', async () => {
    const { service } = build();
    await service.begin(input);
    await service.complete('r1', 200, { resourceId: 'x' });
    await expect(service.begin(input)).resolves.toMatchObject({ kind: 'replay' });
  });

  it.each([
    ['the same content', { a: 1 }],
    ['other content', { a: 2 }],
  ])('treats an expired completed record as a new key for %s', async (_n, requestBody) => {
    const { service, expire, stored } = build();
    await service.begin(input);
    await service.complete('r1', 200, { resourceId: 'x' });
    expire();
    await expect(service.begin({ ...input, requestBody })).resolves.toEqual({
      kind: 'proceed',
      recordId: 'r1',
    });
    expect(stored().status).toBe('in_progress');
    expect(stored().responseBody).toBe(Prisma.DbNull);
    expect(stored().expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('gives clinical records the clinical lifetime', async () => {
    const { service, stored } = build();
    await service.begin(input, true);
    expect(stored().expiresAt.getTime() - Date.now()).toBeGreaterThan(90 * TTL);
  });

  it('deletes only expired records', async () => {
    const { service, prisma } = build();
    const now = new Date('2026-01-01T00:00:00Z');
    await expect(service.purgeExpired(now)).resolves.toBe(3);
    expect(prisma.idempotencyRecord.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lte: now } },
    });
  });
});
