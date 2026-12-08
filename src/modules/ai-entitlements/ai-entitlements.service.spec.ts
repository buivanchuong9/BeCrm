import { AiEntitlementsService } from './ai-entitlements.service';

const plan = {
  code: 'free',
  name: 'Free',
  annualPriceVnd: 0,
  monthlyIncludedCredits: 3,
  extraCreditUnitPriceVnd: 6_900,
  description: 'Free plan',
  features: [],
};

describe('AiEntitlementsService quota ledger', () => {
  let prisma: any;
  let tx: any;
  let service: AiEntitlementsService;

  beforeEach(() => {
    tx = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      patient: { findUniqueOrThrow: jest.fn().mockResolvedValue({ userId: 'user-1' }) },
      aiPlan: { findUniqueOrThrow: jest.fn().mockResolvedValue(plan) },
      aiCreditGrant: { aggregate: jest.fn().mockResolvedValue({ _sum: { credits: null } }) },
      patientAiEntitlement: {
        findUniqueOrThrow: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      aiUsageEvent: {
        count: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'usage-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    prisma = {
      patientAiEntitlement: {
        upsert: jest.fn().mockResolvedValue({
          patientId: 'patient-1',
          planCode: 'free',
          extraCreditBalance: 0,
          plan,
        }),
      },
      $transaction: jest.fn(async (callback: (transaction: any) => unknown) => callback(tx)),
    };
    service = new AiEntitlementsService(
      prisma,
      { findByUserId: jest.fn() } as any,
      { write: jest.fn() } as any,
    );
  });

  it('reserves an included credit while monthly plan quota remains', async () => {
    tx.patientAiEntitlement.findUniqueOrThrow.mockResolvedValue({
      plan,
      extraCreditBalance: 0,
    });
    tx.aiUsageEvent.count.mockResolvedValue(2);

    await expect(service.reserve('patient-1', 'user-1', 'request-1')).resolves.toEqual({
      id: 'usage-1',
    });

    expect(tx.aiUsageEvent.count).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ allowanceKind: 'included' }),
      }),
    );
    expect(tx.patientAiEntitlement.update).not.toHaveBeenCalled();
    expect(tx.aiUsageEvent.create).toHaveBeenCalledWith({
      data: {
        patientId: 'patient-1',
        actorId: 'user-1',
        requestId: 'request-1',
        allowanceKind: 'included',
      },
      select: { id: true },
    });
  });

  it('atomically consumes one purchased credit after included quota is exhausted', async () => {
    tx.patientAiEntitlement.findUniqueOrThrow.mockResolvedValue({
      plan,
      extraCreditBalance: 2,
    });
    tx.aiUsageEvent.count.mockResolvedValue(3);

    await service.reserve('patient-1', 'user-1');

    expect(tx.patientAiEntitlement.update).toHaveBeenCalledWith({
      where: { patientId: 'patient-1' },
      data: {
        extraCreditBalance: { decrement: 1 },
        version: { increment: 1 },
      },
    });
    expect(tx.aiUsageEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ allowanceKind: 'purchased' }),
      }),
    );
  });

  it('rejects before inference when both included and purchased quota are exhausted', async () => {
    tx.patientAiEntitlement.findUniqueOrThrow.mockResolvedValue({
      plan,
      extraCreditBalance: 0,
    });
    tx.aiUsageEvent.count.mockResolvedValue(3);

    await expect(service.reserve('patient-1', 'user-1')).rejects.toMatchObject({
      code: 'AI_QUOTA_EXHAUSTED',
      status: 402,
    });

    expect(tx.aiUsageEvent.create).not.toHaveBeenCalled();
  });

  it('lets granted credits extend this month before any purchased credit is spent', async () => {
    tx.patientAiEntitlement.findUniqueOrThrow.mockResolvedValue({ plan, extraCreditBalance: 2 });
    tx.aiUsageEvent.count.mockResolvedValue(3);
    tx.aiCreditGrant.aggregate.mockResolvedValue({ _sum: { credits: 5 } });

    await service.reserve('patient-1', 'user-1');

    expect(tx.patientAiEntitlement.update).not.toHaveBeenCalled();
  });

  it('applies grants to an account without a patient profile, up to the granted number', async () => {
    tx.aiCreditGrant.aggregate.mockResolvedValue({ _sum: { credits: 2 } });
    tx.aiUsageEvent.count.mockResolvedValue(4);
    await expect(service.reserveForAccount('user-1')).resolves.toEqual({ id: 'usage-1' });

    tx.aiUsageEvent.count.mockResolvedValue(5);
    await expect(service.reserveForAccount('user-1')).rejects.toMatchObject({
      code: 'AI_QUOTA_EXHAUSTED',
    });
  });

  it('shows the plans to an account without a patient profile and says one is needed', async () => {
    prisma.aiPlan = { findMany: jest.fn().mockResolvedValue([plan]) };
    prisma.aiUsageEvent = { count: jest.fn().mockResolvedValue(1) };
    prisma.aiCreditGrant = tx.aiCreditGrant;

    const { data } = await service.getSelfSummary({ userId: 'user-1' } as any);

    expect(data).toMatchObject({ needsProfile: true, includedQuota: 3, remainingCredits: 2 });
    expect(data.availablePlans).toHaveLength(1);
  });
});
