import 'reflect-metadata';
import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Prisma, UserRole } from '@prisma/client';
import { ClinicalWriteGuard } from '../../core/security/clinical-write.guard';
import { ROLES_KEY } from '../../common/authorization/roles.decorator';
import { AppError } from '../../core/errors/app-error';
import { withWriteConflictRetry } from '../../core/database/write-conflict-retry';
import { SelfSkinAnalysisController } from './self-skin-analysis.controller';
import { SelfSkinAnalysisService } from './self-skin-analysis.service';
import { SkinAnalysisCaseService } from './skin-analysis-case.service';

jest.mock('argon2', () => ({}));

const conflict = () =>
  new Prisma.PrismaClientKnownRequestError('conflict', { code: 'P2034', clientVersion: 'test' });

const aiResult = {
  caseId: '00000000-0000-4000-8000-000000000001',
  status: 'completed',
  model: 'm',
  modelVersion: 'v1',
  labelsVersion: 'l1',
  preprocessingVersion: 'p1',
  labelsConfigured: true,
  generatedAt: '2026-01-01T00:00:00.000Z',
  images: [],
  aggregate: { abstainReasons: [] },
  triage: { level: 'routine' },
  disclaimer: 'from ai',
};

function build(options: { patientId?: string | null } = {}) {
  const tx = {
    aISkinAnalysisCase: { create: jest.fn(async () => undefined) },
    aISkinAnalysisArtifact: { createMany: jest.fn(async () => undefined) },
  };
  // Any other model on the transaction or client would be a clinical write and throw.
  const prisma: any = {
    $transaction: jest.fn(async (fn: any) => fn(tx)),
    aISkinAnalysisCase: {
      findMany: jest.fn(async () => []),
      findFirst: jest.fn(async ({ where }: any) =>
        where.id === aiResult.caseId && where.ownerUserId === 'owner'
          ? {
              ...aiResult,
              id: aiResult.caseId,
              bodyRegion: 'arm',
              generatedAt: new Date(),
              artifacts: [],
              triageOutput: {},
              aggregateOutput: {},
              symptomSnapshot: [],
            }
          : null,
      ),
    },
  };
  const entitlements: any = {
    reserve: jest.fn(async () => ({ id: 'res-patient' })),
    reserveForAccount: jest.fn(async () => ({ id: 'res-account' })),
    release: jest.fn(async () => undefined),
    completeInTransaction: jest.fn(async () => undefined),
  };
  const audit: any = { write: jest.fn(async () => null) };
  const events: any = { emit: jest.fn() };
  const encounters: any = { create: jest.fn(), findVisibleById: jest.fn() };
  const patients: any = {
    findByUserId: jest.fn(async () => (options.patientId ? { id: options.patientId } : null)),
  };
  const config: any = {
    get: () => ({ serviceUrl: 'http://ai', timeoutMs: 1000, maxResponseBytes: 100_000 }),
  };
  const cases = new SkinAnalysisCaseService(
    config,
    patients,
    encounters,
    audit,
    prisma,
    entitlements,
    events,
  );
  const service = new SelfSkinAnalysisService(config, prisma, patients, cases);
  return { service, prisma, tx, entitlements, audit, events, encounters };
}

const principal = (userId: string): any => ({ userId, memberships: [] });
const files: any = { closeup: [{ buffer: Buffer.from('x'), mimetype: 'image/jpeg', originalname: 'a.jpg' }] };
const dto: any = { bodyRegion: 'arm' };
const run = (service: SelfSkinAnalysisService, userId = 'owner') =>
  service.analyze(principal(userId), files, dto, { requestId: 'r' });

describe('self-service skin analysis', () => {
  const realFetch = global.fetch;
  const okFetch = () =>
    jest.fn(async () => new Response(JSON.stringify(aiResult), { status: 200 }));
  beforeEach(() => {
    global.fetch = okFetch() as never;
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  it('stores an account-owned case with no patient, encounter or clinical event', async () => {
    const { service, tx, events, encounters, entitlements } = build();
    const result = await run(service);

    expect(result.data.notADiagnosis).toBe(true);
    expect(result.data.disclaimer).toContain('không phải chẩn đoán');
    expect((tx.aISkinAnalysisCase.create.mock.calls as any)[0][0].data).toMatchObject({
      ownerUserId: 'owner',
      patientId: null,
      encounterId: null,
      organizationId: null,
    });
    expect(events.emit).not.toHaveBeenCalled();
    expect(encounters.create).not.toHaveBeenCalled();
    expect(entitlements.reserveForAccount).toHaveBeenCalledWith('owner', 'r');
    expect(entitlements.reserve).not.toHaveBeenCalled();
  });

  it("charges the caller's own patient allowance when they have a profile, without linking the case", async () => {
    const { service, tx, entitlements } = build({ patientId: 'pat-1' });
    await run(service);
    expect(entitlements.reserve).toHaveBeenCalledWith('pat-1', 'owner', 'r');
    expect((tx.aISkinAnalysisCase.create.mock.calls as any)[0][0].data.patientId).toBeNull();
  });

  it('lets the owner read the case and gives everyone else 404', async () => {
    const { service } = build();
    await expect(service.detail(principal('owner'), aiResult.caseId)).resolves.toBeDefined();
    await expect(service.detail(principal('other'), aiResult.caseId)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('lists only by the token user id', async () => {
    const { service, prisma } = build();
    await service.list(principal('owner'));
    expect(prisma.aISkinAnalysisCase.findMany.mock.calls[0][0].where).toEqual({
      ownerUserId: 'owner',
    });
  });

  it.each(Object.values(UserRole))('lets a %s create one (no role or clinical-write gate)', (role) => {
    const handler = SelfSkinAnalysisController.prototype.analyze;
    expect(Reflect.getMetadata(ROLES_KEY, handler)).toBeUndefined();
    expect(Reflect.getMetadata(ROLES_KEY, SelfSkinAnalysisController)).toBeUndefined();
    const context = {
      getHandler: () => handler,
      getClass: () => SelfSkinAnalysisController,
      switchToHttp: () => ({ getRequest: () => ({ user: { memberships: [{ role }] } }) }),
    } as unknown as ExecutionContext;
    expect(new ClinicalWriteGuard(new Reflector()).canActivate(context)).toBe(true);
  });

  it('audits a quota rejection with no image or health detail', async () => {
    const { service, entitlements, audit } = build();
    entitlements.reserveForAccount.mockRejectedValue(
      new AppError('AI_QUOTA_EXHAUSTED', 'hết lượt', 402),
    );
    await expect(run(service)).rejects.toMatchObject({ status: 402 });
    expect(global.fetch).not.toHaveBeenCalled();
    const entry = audit.write.mock.calls[0][0];
    expect(entry).toMatchObject({
      actorId: 'owner',
      action: 'ai.skin_analysis_case.quota_denied',
      result: 'denied',
      afterRedacted: { selfService: true, reason: 'quota_exhausted' },
    });
    expect(JSON.stringify(entry)).not.toContain('arm');
  });

  it('releases the usage and reports 503 when the AI service is unreachable, fabricating nothing', async () => {
    global.fetch = jest.fn(async () => {
      throw new Error('ECONNREFUSED');
    }) as never;
    const { service, entitlements, tx, audit } = build();
    await expect(run(service)).rejects.toMatchObject({ status: 503 });
    expect(entitlements.release).toHaveBeenCalledWith('res-account', 'ai_analysis_failed');
    expect(tx.aISkinAnalysisCase.create).not.toHaveBeenCalled();
    expect(audit.write.mock.calls[0][0]).toMatchObject({
      result: 'error',
      afterRedacted: { stage: 'ai_call' },
    });
  });

  it('retries a write conflict while saving instead of calling it an AI failure', async () => {
    const { service, prisma, entitlements } = build();
    prisma.$transaction.mockRejectedValueOnce(conflict());
    await expect(run(service)).resolves.toBeDefined();
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(entitlements.release).not.toHaveBeenCalled();
  });

  it('reports a persistent conflict as an accounting problem and releases the usage', async () => {
    const { service, prisma, entitlements } = build();
    prisma.$transaction.mockRejectedValue(conflict());
    await expect(run(service)).rejects.toMatchObject({ response: { code: 'AI_USAGE_BUSY' } });
    expect(entitlements.release).toHaveBeenCalledWith('res-account', 'AI_USAGE_BUSY');
  });

  it('reports any other save failure as AI_RESULT_SAVE_FAILED', async () => {
    const { service, prisma } = build();
    prisma.$transaction.mockRejectedValue(new Error('disk'));
    await expect(run(service)).rejects.toMatchObject({
      response: { code: 'AI_RESULT_SAVE_FAILED' },
    });
  });

  it('deletes only self-service images older than the retention period', async () => {
    const { prisma } = build();
    prisma.aISkinAnalysisArtifact = { deleteMany: jest.fn(async () => ({ count: 2 })) };
    const config: any = { get: () => ({ selfImageRetentionDays: 10 }) };
    const service = new SelfSkinAnalysisService(config, prisma, {} as never, {} as never);
    await service.purgeExpiredImages(new Date('2026-01-11T00:00:00Z'));
    expect(prisma.aISkinAnalysisArtifact.deleteMany).toHaveBeenCalledWith({
      where: {
        case: { ownerUserId: { not: null }, createdAt: { lt: new Date('2026-01-01T00:00:00Z') } },
      },
    });
  });
});

describe('withWriteConflictRetry', () => {
  it('does not retry other errors', async () => {
    const operation = jest.fn(async () => {
      throw new Error('other');
    });
    await expect(withWriteConflictRetry(operation)).rejects.toThrow('other');
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('is bounded', async () => {
    const operation = jest.fn(async () => {
      throw conflict();
    });
    await expect(withWriteConflictRetry(operation)).rejects.toMatchObject({ status: 503 });
    expect(operation).toHaveBeenCalledTimes(4);
  });
});
