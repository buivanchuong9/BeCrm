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
        if (record.status !== where.status || +record.updatedAt !== +where.updatedAt) {
          return { count: 0 };
        }
        Object.assign(record, data);
        return { count: 1 };
      }),
    },
  };
  const service = new IdempotencyService(prisma, {
    get: () => ({ inProgressTtlMs: TTL }),
  } as never);
  return { service, prisma, age: (ms: number) => (record.updatedAt = new Date(Date.now() - ms)) };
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
