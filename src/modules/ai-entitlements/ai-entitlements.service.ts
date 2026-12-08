import { HttpStatus, Injectable } from '@nestjs/common';
import { AiAllowanceKind, Prisma } from '@prisma/client';
import { AuditService } from '../../core/audit/audit.service';
import { PrismaService } from '../../core/database/prisma.service';
import { withWriteConflictRetry } from '../../core/database/write-conflict-retry';
import {
  AppError,
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { PatientsRepository } from '../patients/patients.repository';

const DEFAULT_PLAN_CODE = 'free';
const PURCHASE_MIN_CREDITS = 1;
const PURCHASE_MAX_CREDITS = 100;
const STALE_RESERVATION_MS = 15 * 60 * 1000;

interface RequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

/**
 * Approving grants something paid for, so it takes a second person: not whoever asked,
 * and not the patient who benefits. Anyone allowed to decide may still withdraw their own.
 */
export function assertNotSelfApproval(
  principal: AuthenticatedPrincipal,
  decision: 'approved' | 'rejected',
  requestedBy: string,
  patientUserId: string | null,
): void {
  if (decision !== 'approved') return;
  if (principal.userId === requestedBy || principal.userId === patientUserId) {
    throw new ForbiddenAppError(
      'AUTH_FORBIDDEN',
      'Không thể tự duyệt yêu cầu của chính mình. Cần một người quản trị khác duyệt.',
    );
  }
}

@Injectable()
export class AiEntitlementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly patients: PatientsRepository,
    private readonly audit: AuditService,
  ) {}

  async getSelfSummary(principal: AuthenticatedPrincipal) {
    const patient = await this.patients.findByUserId(principal.userId);
    if (!patient) return { data: await this.accountSummary(principal.userId) };
    return { data: await this.summary(patient.id) };
  }

  /** The same shape for an account with no patient profile: the default plan, charged to the
   * account. Buying needs a profile first, which `needsProfile` tells the screen. */
  private async accountSummary(userId: string) {
    const { start, end } = this.monthBounds();
    const [plans, includedUsed, granted] = await Promise.all([
      this.prisma.aiPlan.findMany({ where: { active: true }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.aiUsageEvent.count({
        where: {
          ownerUserId: userId,
          status: 'completed',
          reservedAt: { gte: start, lt: end },
        },
      }),
      this.grantedThisMonth(this.prisma, userId),
    ]);
    const plan = plans.find((item) => item.code === DEFAULT_PLAN_CODE);
    if (!plan) throw new NotFoundAppError('Không tìm thấy gói AI.');
    const quota = plan.monthlyIncludedCredits;
    const total = quota === null ? null : quota + granted;
    return {
      needsProfile: true,
      plan: this.mapPlan(plan),
      availablePlans: plans.map((item) => this.mapPlan(item)),
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
      includedQuota: total,
      includedUsed,
      extraCreditBalance: 0,
      remainingCredits: total === null ? null : Math.max(0, total - includedUsed),
      usagePercent: total ? Math.min(100, Math.round((includedUsed / total) * 100)) : 0,
      purchaseMinCredits: PURCHASE_MIN_CREDITS,
      purchaseMaxCredits: PURCHASE_MAX_CREDITS,
      purchaseUnitPriceVnd: plan.extraCreditUnitPriceVnd,
      usageHistory: [],
      pendingRequests: [],
    };
  }

  async summary(patientId: string) {
    const entitlement = await this.ensureEntitlement(patientId);
    const { start, end } = this.monthBounds();
    const [includedUsed, usageRows, plans, creditRequests, planRequests] = await Promise.all([
      this.prisma.aiUsageEvent.count({
        where: {
          patientId,
          status: 'completed',
          allowanceKind: 'included',
          occurredAt: { gte: start, lt: end },
        },
      }),
      this.prisma.aiUsageEvent.findMany({
        where: { patientId, status: 'completed', caseId: { not: null } },
        include: {
          case: {
            select: {
              bodyRegion: true,
              status: true,
              modelVersion: true,
              generatedAt: true,
            },
          },
        },
        orderBy: { occurredAt: 'desc' },
        take: 50,
      }),
      this.prisma.aiPlan.findMany({
        where: { active: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.aiCreditPurchaseRequest.findMany({
        where: { patientId, status: 'pending' },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.aiPlanChangeRequest.findMany({
        where: { patientId, status: 'pending' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const quota = entitlement.plan.monthlyIncludedCredits;
    const { userId } = await this.prisma.patient.findUniqueOrThrow({
      where: { id: patientId },
      select: { userId: true },
    });
    const granted = await this.grantedThisMonth(this.prisma, userId);
    const monthlyTotal = quota === null ? null : quota + granted;
    const includedRemaining =
      monthlyTotal === null ? null : Math.max(0, monthlyTotal - includedUsed);
    const remainingCredits =
      includedRemaining === null ? null : includedRemaining + entitlement.extraCreditBalance;
    const usagePercent = monthlyTotal
      ? Math.min(100, Math.round((includedUsed / monthlyTotal) * 100))
      : 0;

    return {
      plan: this.mapPlan(entitlement.plan),
      availablePlans: plans.map((plan) => this.mapPlan(plan)),
      periodStart: start.toISOString(),
      periodEnd: end.toISOString(),
      includedQuota: monthlyTotal,
      includedUsed,
      extraCreditBalance: entitlement.extraCreditBalance,
      remainingCredits,
      usagePercent,
      purchaseMinCredits: PURCHASE_MIN_CREDITS,
      purchaseMaxCredits: PURCHASE_MAX_CREDITS,
      purchaseUnitPriceVnd: entitlement.plan.extraCreditUnitPriceVnd,
      usageHistory: usageRows.flatMap((row) =>
        row.case && row.caseId && row.occurredAt
          ? [
              {
                id: row.id,
                caseId: row.caseId,
                occurredAt: row.occurredAt.toISOString(),
                bodyRegion: row.case.bodyRegion,
                resultStatus: row.case.status,
                modelVersion: row.case.modelVersion,
                allowanceKind: row.allowanceKind,
              },
            ]
          : [],
      ),
      pendingRequests: [
        ...creditRequests.map((request) => ({
          id: request.id,
          type: 'credit_purchase',
          status: request.status,
          credits: request.credits,
          totalPriceVnd: request.totalPriceVnd,
          createdAt: request.createdAt.toISOString(),
        })),
        ...planRequests.map((request) => ({
          id: request.id,
          type: 'plan_change',
          status: request.status,
          planCode: request.requestedPlanCode,
          totalPriceVnd: request.quotedPriceVnd,
          createdAt: request.createdAt.toISOString(),
        })),
      ].sort((left, right) => right.createdAt.localeCompare(left.createdAt)),
    };
  }

  async createCreditPurchase(
    principal: AuthenticatedPrincipal,
    credits: number,
    context: RequestContext,
  ) {
    const patient = await this.patients.findByUserId(principal.userId);
    if (!patient) throw new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND');
    if (credits < PURCHASE_MIN_CREDITS || credits > PURCHASE_MAX_CREDITS) {
      throw new ValidationAppError([
        {
          field: 'credits',
          code: 'VALIDATION_ERROR',
          message: `Số lượt phải từ ${PURCHASE_MIN_CREDITS} đến ${PURCHASE_MAX_CREDITS}.`,
        },
      ]);
    }
    const entitlement = await this.ensureEntitlement(patient.id);
    if (entitlement.plan.monthlyIncludedCredits === null) {
      throw new ConflictAppError(
        'AI_PLAN_UNLIMITED',
        'Gói hiện tại đã không giới hạn lượt phân tích AI.',
      );
    }
    const unitPriceVnd = entitlement.plan.extraCreditUnitPriceVnd;
    const request = await this.prisma.aiCreditPurchaseRequest.create({
      data: {
        patientId: patient.id,
        requestedBy: principal.userId,
        credits,
        unitPriceVnd,
        totalPriceVnd: credits * unitPriceVnd,
      },
    });
    await this.audit.write({
      actorId: principal.userId,
      action: 'ai.credit_purchase.requested',
      resourceType: 'ai_credit_purchase_request',
      resourceId: request.id,
      patientId: patient.id,
      organizationId: patient.organizationId,
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      result: 'success',
      afterRedacted: { credits, unitPriceVnd, totalPriceVnd: request.totalPriceVnd },
    });
    return {
      data: {
        id: request.id,
        type: 'credit_purchase',
        status: request.status,
        credits: request.credits,
        totalPriceVnd: request.totalPriceVnd,
        createdAt: request.createdAt.toISOString(),
      },
    };
  }

  async createPlanChange(
    principal: AuthenticatedPrincipal,
    planCode: string,
    context: RequestContext,
  ) {
    const patient = await this.patients.findByUserId(principal.userId);
    if (!patient) throw new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND');
    const [entitlement, requestedPlan] = await Promise.all([
      this.ensureEntitlement(patient.id),
      this.prisma.aiPlan.findFirst({ where: { code: planCode, active: true } }),
    ]);
    if (!requestedPlan) throw new NotFoundAppError('Không tìm thấy gói AI.');
    if (requestedPlan.code === entitlement.planCode) {
      throw new ConflictAppError('AI_PLAN_ALREADY_ACTIVE', 'Gói AI này đang được áp dụng.');
    }
    const existing = await this.prisma.aiPlanChangeRequest.findFirst({
      where: { patientId: patient.id, status: 'pending' },
    });
    if (existing) {
      throw new ConflictAppError('AI_PLAN_CHANGE_PENDING', 'Đã có yêu cầu đổi gói đang chờ xử lý.');
    }
    const request = await this.prisma.aiPlanChangeRequest.create({
      data: {
        patientId: patient.id,
        requestedBy: principal.userId,
        requestedPlanCode: requestedPlan.code,
        quotedPriceVnd: requestedPlan.annualPriceVnd,
      },
    });
    await this.audit.write({
      actorId: principal.userId,
      action: 'ai.plan_change.requested',
      resourceType: 'ai_plan_change_request',
      resourceId: request.id,
      patientId: patient.id,
      organizationId: patient.organizationId,
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
      result: 'success',
      afterRedacted: {
        fromPlanCode: entitlement.planCode,
        requestedPlanCode: requestedPlan.code,
        quotedPriceVnd: requestedPlan.annualPriceVnd,
      },
    });
    return {
      data: {
        id: request.id,
        type: 'plan_change',
        status: request.status,
        planCode: request.requestedPlanCode,
        totalPriceVnd: request.quotedPriceVnd,
        createdAt: request.createdAt.toISOString(),
      },
    };
  }

  async reserve(patientId: string, actorId: string, requestId?: string): Promise<{ id: string }> {
    await withWriteConflictRetry(() => this.ensureEntitlement(patientId));
    return withWriteConflictRetry(() => this.reserveForPatient(patientId, actorId, requestId));
  }

  /** Quota for an account with no patient profile: the default plan's monthly allowance,
   * with no purchased credits (those are bought per patient). */
  async reserveForAccount(userId: string, requestId?: string): Promise<{ id: string }> {
    return withWriteConflictRetry(() =>
      this.prisma.$transaction(
        async (tx) => {
          await tx.aiUsageEvent.updateMany({
            where: {
              ownerUserId: userId,
              status: 'reserved',
              reservedAt: { lt: new Date(Date.now() - STALE_RESERVATION_MS) },
            },
            data: {
              status: 'released',
              releasedAt: new Date(),
              releaseReason: 'stale_reservation_timeout',
            },
          });
          const plan = await tx.aiPlan.findUniqueOrThrow({ where: { code: DEFAULT_PLAN_CODE } });
          const { start, end } = this.monthBounds();
          const used = await tx.aiUsageEvent.count({
            where: {
              ownerUserId: userId,
              status: { in: ['reserved', 'completed'] },
              reservedAt: { gte: start, lt: end },
            },
          });
          const granted = await this.grantedThisMonth(tx, userId);
          if (
            plan.monthlyIncludedCredits !== null &&
            used >= plan.monthlyIncludedCredits + granted
          ) {
            throw new AppError(
              'AI_QUOTA_EXHAUSTED',
              'Đã hết lượt phân tích AI trong tháng này.',
              HttpStatus.PAYMENT_REQUIRED,
            );
          }
          return tx.aiUsageEvent.create({
            data: {
              ownerUserId: userId,
              actorId: userId,
              requestId: requestId ?? null,
              allowanceKind: 'included',
            },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      ),
    );
  }

  private reserveForPatient(patientId: string, actorId: string, requestId?: string) {
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`
          SELECT patient_id
          FROM patient_ai_entitlements
          WHERE patient_id = ${patientId}::uuid
          FOR UPDATE
        `;
        await this.releaseStaleReservations(tx, patientId);
        const entitlement = await tx.patientAiEntitlement.findUniqueOrThrow({
          where: { patientId },
          include: { plan: true },
        });
        const { start, end } = this.monthBounds();
        const activeIncludedUsage = await tx.aiUsageEvent.count({
          where: {
            patientId,
            status: { in: ['reserved', 'completed'] },
            allowanceKind: 'included',
            reservedAt: { gte: start, lt: end },
          },
        });

        let allowanceKind: AiAllowanceKind = 'included';
        const quota = entitlement.plan.monthlyIncludedCredits;
        const { userId } = await tx.patient.findUniqueOrThrow({
          where: { id: patientId },
          select: { userId: true },
        });
        const granted = await this.grantedThisMonth(tx, userId);
        if (quota !== null && activeIncludedUsage >= quota + granted) {
          if (entitlement.extraCreditBalance <= 0) {
            throw new AppError(
              'AI_QUOTA_EXHAUSTED',
              'Đã hết lượt phân tích AI. Vui lòng mua thêm lượt hoặc nâng cấp gói.',
              HttpStatus.PAYMENT_REQUIRED,
            );
          }
          allowanceKind = 'purchased';
          await tx.patientAiEntitlement.update({
            where: { patientId },
            data: {
              extraCreditBalance: { decrement: 1 },
              version: { increment: 1 },
            },
          });
        }

        const usage = await tx.aiUsageEvent.create({
          data: {
            patientId,
            actorId,
            requestId: requestId ?? null,
            allowanceKind,
          },
          select: { id: true },
        });
        return usage;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  async completeInTransaction(
    tx: Prisma.TransactionClient,
    reservationId: string,
    caseId: string,
    occurredAt: Date,
  ) {
    const result = await tx.aiUsageEvent.updateMany({
      where: { id: reservationId, status: 'reserved' },
      data: { status: 'completed', caseId, occurredAt },
    });
    if (result.count !== 1) {
      throw new ConflictAppError(
        'AI_USAGE_RESERVATION_INVALID',
        'Lượt dùng AI đã giữ chỗ không còn hiệu lực.',
      );
    }
  }

  async release(reservationId: string, reason: string) {
    await withWriteConflictRetry(() => this.releaseOnce(reservationId, reason));
  }

  private async releaseOnce(reservationId: string, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const reservation = await tx.aiUsageEvent.findUnique({
        where: { id: reservationId },
        select: { patientId: true, allowanceKind: true, status: true },
      });
      if (!reservation || reservation.status !== 'reserved') return;
      const released = await tx.aiUsageEvent.updateMany({
        where: { id: reservationId, status: 'reserved' },
        data: {
          status: 'released',
          releasedAt: new Date(),
          releaseReason: reason.slice(0, 200),
        },
      });
      if (
        released.count === 1 &&
        reservation.allowanceKind === 'purchased' &&
        reservation.patientId
      ) {
        await tx.patientAiEntitlement.update({
          where: { patientId: reservation.patientId },
          data: {
            extraCreditBalance: { increment: 1 },
            version: { increment: 1 },
          },
        });
      }
    });
  }

  async decideCreditPurchase(
    principal: AuthenticatedPrincipal,
    requestId: string,
    decision: 'approved' | 'rejected',
  ) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.aiCreditPurchaseRequest.findUnique({ where: { id: requestId } });
      if (!request) throw new NotFoundAppError('Không tìm thấy yêu cầu mua thêm lượt AI.');
      const patient = await this.patients.findVisibleById(principal, request.patientId);
      if (!patient) {
        throw new NotFoundAppError('Không tìm thấy yêu cầu mua thêm lượt AI.');
      }
      assertNotSelfApproval(principal, decision, request.requestedBy, patient.userId);
      const changed = await tx.aiCreditPurchaseRequest.updateMany({
        where: { id: requestId, status: 'pending' },
        data: {
          status: decision,
          decidedBy: principal.userId,
          decidedAt: new Date(),
        },
      });
      if (changed.count !== 1) {
        throw new ConflictAppError(
          'AI_REQUEST_ALREADY_DECIDED',
          'Yêu cầu này đã được xử lý trước đó.',
        );
      }
      if (decision === 'approved') {
        await tx.patientAiEntitlement.upsert({
          where: { patientId: request.patientId },
          update: {
            extraCreditBalance: { increment: request.credits },
            version: { increment: 1 },
          },
          create: {
            patientId: request.patientId,
            planCode: DEFAULT_PLAN_CODE,
            extraCreditBalance: request.credits,
          },
        });
      }
      return { data: { id: request.id, status: decision } };
    });
  }

  async decidePlanChange(
    principal: AuthenticatedPrincipal,
    requestId: string,
    decision: 'approved' | 'rejected',
  ) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.aiPlanChangeRequest.findUnique({ where: { id: requestId } });
      if (!request) throw new NotFoundAppError('Không tìm thấy yêu cầu đổi gói AI.');
      const patient = await this.patients.findVisibleById(principal, request.patientId);
      if (!patient) {
        throw new NotFoundAppError('Không tìm thấy yêu cầu đổi gói AI.');
      }
      assertNotSelfApproval(principal, decision, request.requestedBy, patient.userId);
      const changed = await tx.aiPlanChangeRequest.updateMany({
        where: { id: requestId, status: 'pending' },
        data: {
          status: decision,
          decidedBy: principal.userId,
          decidedAt: new Date(),
        },
      });
      if (changed.count !== 1) {
        throw new ConflictAppError(
          'AI_REQUEST_ALREADY_DECIDED',
          'Yêu cầu này đã được xử lý trước đó.',
        );
      }
      if (decision === 'approved') {
        await tx.patientAiEntitlement.upsert({
          where: { patientId: request.patientId },
          update: {
            planCode: request.requestedPlanCode,
            version: { increment: 1 },
          },
          create: {
            patientId: request.patientId,
            planCode: request.requestedPlanCode,
          },
        });
      }
      return { data: { id: request.id, status: decision } };
    });
  }

  /** Purchases and plan changes still waiting for a decision, within the caller's reach. */
  async listPendingRequests(principal: AuthenticatedPrincipal) {
    const where: Prisma.AiPlanChangeRequestWhereInput = { status: 'pending' };
    if (!principal.memberships.some((m) => m.role === 'super_administrator')) {
      where.patient = {
        organizationId: { in: principal.memberships.map((m) => m.organizationId) },
      };
    }
    const query = {
      include: { patient: { select: { name: true, code: true, email: true } } },
      orderBy: { createdAt: 'asc' as const },
      take: 100,
    };
    const [purchases, planChanges] = await Promise.all([
      this.prisma.aiCreditPurchaseRequest.findMany({
        where: where as Prisma.AiCreditPurchaseRequestWhereInput,
        ...query,
      }),
      this.prisma.aiPlanChangeRequest.findMany({ where, ...query }),
    ]);
    return {
      data: [
        ...purchases.map((request) => ({
          id: request.id,
          type: 'credit_purchase',
          credits: request.credits,
          totalPriceVnd: request.totalPriceVnd,
          createdAt: request.createdAt.toISOString(),
          patient: request.patient,
        })),
        ...planChanges.map((request) => ({
          id: request.id,
          type: 'plan_change',
          planCode: request.requestedPlanCode,
          totalPriceVnd: request.quotedPriceVnd,
          createdAt: request.createdAt.toISOString(),
          patient: request.patient,
        })),
      ].sort((left, right) => left.createdAt.localeCompare(right.createdAt)),
    };
  }

  /** Where an account stands this month, for the super administrator's top-up screen. */
  async accountQuota(email: string) {
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email.trim(), mode: 'insensitive' } },
      select: { id: true, email: true, displayName: true },
    });
    if (!user) throw new NotFoundAppError('Không tìm thấy tài khoản với email này.');
    const { start, end } = this.monthBounds();
    // The same ledger the analysis itself charges: the patient profile if there is one.
    const patient = await this.patients.findByUserId(user.id);
    const entitlement = patient
      ? await this.prisma.patientAiEntitlement.findUnique({
          where: { patientId: patient.id },
          include: { plan: true },
        })
      : null;
    const plan =
      entitlement?.plan ??
      (await this.prisma.aiPlan.findUniqueOrThrow({ where: { code: DEFAULT_PLAN_CODE } }));
    const used = await this.prisma.aiUsageEvent.count({
      where: {
        ...(patient
          ? { patientId: patient.id, allowanceKind: 'included' }
          : { ownerUserId: user.id }),
        status: { in: ['reserved', 'completed'] },
        reservedAt: { gte: start, lt: end },
      },
    });
    const granted = await this.grantedThisMonth(this.prisma, user.id);
    const quota = plan.monthlyIncludedCredits;
    return {
      data: {
        userId: user.id,
        email: user.email,
        displayName: user.displayName,
        monthlyQuota: quota,
        granted,
        used,
        remaining:
          quota === null
            ? null
            : Math.max(0, quota + granted - used) + (entitlement?.extraCreditBalance ?? 0),
        periodEnd: end.toISOString(),
      },
    };
  }

  /** Free credits for the current month only. Nothing is bought and nothing carries over. */
  async grantCredits(
    principal: AuthenticatedPrincipal,
    email: string,
    credits: number,
    context: RequestContext,
  ) {
    const { data: account } = await this.accountQuota(email);
    await this.prisma.$transaction(async (tx) => {
      const grant = await tx.aiCreditGrant.create({
        data: { userId: account.userId, credits, grantedBy: principal.userId },
      });
      await this.audit.write(
        {
          actorId: principal.userId,
          actorNameSnapshot: principal.displayName,
          action: 'ai.credit_grant.created',
          resourceType: 'ai_credit_grant',
          resourceId: grant.id,
          requestId: context.requestId ?? null,
          ip: context.ip ?? null,
          userAgent: context.userAgent ?? null,
          result: 'success',
          sourceModule: 'ai-entitlements',
          afterRedacted: { userId: account.userId, credits },
        },
        tx,
      );
    });
    return this.accountQuota(email);
  }

  private async grantedThisMonth(db: Prisma.TransactionClient, userId: string | null) {
    if (!userId) return 0;
    const { start, end } = this.monthBounds();
    const total = await db.aiCreditGrant.aggregate({
      where: { userId, createdAt: { gte: start, lt: end } },
      _sum: { credits: true },
    });
    return total._sum.credits ?? 0;
  }

  private async ensureEntitlement(patientId: string) {
    return this.prisma.patientAiEntitlement.upsert({
      where: { patientId },
      update: {},
      create: { patientId, planCode: DEFAULT_PLAN_CODE },
      include: { plan: true },
    });
  }

  private async releaseStaleReservations(tx: Prisma.TransactionClient, patientId: string) {
    const staleBefore = new Date(Date.now() - STALE_RESERVATION_MS);
    const releasedPurchased = await tx.aiUsageEvent.updateMany({
      where: {
        patientId,
        status: 'reserved',
        allowanceKind: 'purchased',
        reservedAt: { lt: staleBefore },
      },
      data: {
        status: 'released',
        releasedAt: new Date(),
        releaseReason: 'stale_reservation_timeout',
      },
    });
    await tx.aiUsageEvent.updateMany({
      where: {
        patientId,
        status: 'reserved',
        allowanceKind: 'included',
        reservedAt: { lt: staleBefore },
      },
      data: {
        status: 'released',
        releasedAt: new Date(),
        releaseReason: 'stale_reservation_timeout',
      },
    });
    if (releasedPurchased.count > 0) {
      await tx.patientAiEntitlement.update({
        where: { patientId },
        data: {
          extraCreditBalance: { increment: releasedPurchased.count },
          version: { increment: 1 },
        },
      });
    }
  }

  private monthBounds(now = new Date()) {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    return { start, end };
  }

  private mapPlan(plan: {
    code: string;
    name: string;
    annualPriceVnd: number;
    monthlyIncludedCredits: number | null;
    extraCreditUnitPriceVnd: number;
    description: string;
    features: Prisma.JsonValue;
  }) {
    return {
      code: plan.code,
      name: plan.name,
      annualPriceVnd: plan.annualPriceVnd,
      monthlyIncludedCredits: plan.monthlyIncludedCredits,
      extraCreditUnitPriceVnd: plan.extraCreditUnitPriceVnd,
      description: plan.description,
      features: Array.isArray(plan.features)
        ? plan.features.filter((feature): feature is string => typeof feature === 'string')
        : [],
    };
  }
}
