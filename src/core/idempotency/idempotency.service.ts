import { Injectable } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { AppConfiguration } from '../configuration/configuration';
import { PrismaService } from '../database/prisma.service';
import { ConflictAppError } from '../errors/app-error';

export interface IdempotencyLookupInput {
  principalId: string | null;
  principalScope: 'user' | 'device' | 'anonymous';
  route: string;
  target?: string;
  idempotencyKey: string;
  requestBody: unknown;
  /** Precomputed content hash, for requests whose content is not a JSON body. */
  fingerprint?: string;
  /** Error for "same key, different content"; defaults to IDEMPOTENCY_KEY_REUSED. */
  mismatch?: () => Error;
}

export type IdempotencyOutcome =
  { kind: 'replay'; status: number; body: unknown } | { kind: 'proceed'; recordId: string };

@Injectable()
export class IdempotencyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfiguration, true>,
  ) {}

  private inProgressError() {
    return new ConflictAppError(
      'IDEMPOTENCY_IN_PROGRESS',
      'Yêu cầu với Idempotency-Key này đang được xử lý. Vui lòng đợi rồi thử lại.',
    );
  }

  /** Takes over a failed or abandoned record. The match on status and timestamp makes sure
   * that of two concurrent retries only one wins. */
  private async claim(record: { id: string; status: string; updatedAt: Date }) {
    const { count } = await this.prisma.idempotencyRecord.updateMany({
      where: { id: record.id, status: record.status as never, updatedAt: record.updatedAt },
      data: { status: 'in_progress', updatedAt: new Date() },
    });
    if (count !== 1) throw this.inProgressError();
  }

  async begin(input: IdempotencyLookupInput, isClinical = false): Promise<IdempotencyOutcome> {
    const fingerprint = input.fingerprint ?? fingerprintOf(input.requestBody);
    const target = input.target ?? '';

    const principalId = input.principalId ?? PLACEHOLDER_NULL_UUID;

    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: {
        uniq_idempotency_scope: {
          principalScope: input.principalScope,
          principalId,
          route: input.route,
          target,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });

    const settings = this.config.get('idempotency', { infer: true });
    const ttlMs = isClinical ? settings.clinicalTtlMs : settings.ttlMs;

    // An expired record no longer holds its key: the request is treated as new, whatever
    // content it carries, and the old response is never served again.
    if (existing && existing.expiresAt.getTime() <= Date.now()) {
      const { count } = await this.prisma.idempotencyRecord.updateMany({
        where: { id: existing.id, updatedAt: existing.updatedAt },
        data: {
          requestFingerprint: fingerprint,
          status: 'in_progress',
          responseStatus: null,
          responseBody: Prisma.DbNull,
          expiresAt: new Date(Date.now() + ttlMs),
          updatedAt: new Date(),
        },
      });
      if (count !== 1) throw this.inProgressError();
      return { kind: 'proceed', recordId: existing.id };
    }

    if (existing) {
      if (existing.requestFingerprint !== fingerprint) {
        if (input.mismatch) throw input.mismatch();
        throw new ConflictAppError(
          'IDEMPOTENCY_KEY_REUSED',
          'Idempotency-Key này đã được dùng với nội dung yêu cầu khác. Vui lòng tạo khóa mới.',
        );
      }
      if (existing.status === 'completed') {
        return {
          kind: 'replay',
          status: existing.responseStatus ?? 200,
          body: existing.responseBody,
        };
      }
      if (existing.status === 'in_progress') {
        const ttl = settings.inProgressTtlMs;
        // Past the TTL the first request is presumed dead, so the key is not locked forever.
        if (Date.now() - existing.updatedAt.getTime() < ttl) throw this.inProgressError();
      }
      await this.claim(existing);
      return { kind: 'proceed', recordId: existing.id };
    }

    const created = await this.prisma.idempotencyRecord
      .create({
        data: {
          principalId,
          principalScope: input.principalScope,
          route: input.route,
          target,
          idempotencyKey: input.idempotencyKey,
          requestFingerprint: fingerprint,
          status: 'in_progress',
          expiresAt: new Date(Date.now() + ttlMs),
        },
      })
      .catch((error: unknown) => {
        // A concurrent request created the same key between the lookup and this insert.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw this.inProgressError();
        }
        throw error;
      });
    return { kind: 'proceed', recordId: created.id };
  }

  /** Removes records past their expiry, together with whatever response they stored. */
  @Cron(CronExpression.EVERY_HOUR)
  async purgeExpired(now: Date = new Date()): Promise<number> {
    const { count } = await this.prisma.idempotencyRecord.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    return count;
  }

  async complete(recordId: string, status: number, body: unknown): Promise<void> {
    await this.prisma.idempotencyRecord.update({
      where: { id: recordId },
      data: {
        status: 'completed',
        responseStatus: status,
        responseBody: body as Prisma.InputJsonValue,
      },
    });
  }

  /** Failed transactions must not leave a completed idempotency record — mark it
   * failed instead so a retry with the same key/body is allowed to proceed again. */
  async fail(recordId: string): Promise<void> {
    await this.prisma.idempotencyRecord.update({
      where: { id: recordId },
      data: { status: 'failed' },
    });
  }
}

const PLACEHOLDER_NULL_UUID = '00000000-0000-0000-0000-000000000000';

function fingerprintOf(body: unknown): string {
  return createHash('sha256')
    .update(JSON.stringify(body ?? {}))
    .digest('hex');
}
