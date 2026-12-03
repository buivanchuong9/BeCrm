import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AppError } from '../errors/app-error';

/** Prisma's code for a transaction aborted by a write conflict or deadlock. */
const WRITE_CONFLICT = 'P2034';
const MAX_ATTEMPTS = 4;
const BASE_DELAY_MS = 50;

const isWriteConflict = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === WRITE_CONFLICT;

const aiUsageBusy = (): Error =>
  new AppError(
    'AI_USAGE_BUSY',
    'Hệ thống đang bận ghi nhận lượt phân tích. Vui lòng thử lại sau ít phút.',
    HttpStatus.SERVICE_UNAVAILABLE,
  );

/** Runs a transaction again, with jittered exponential backoff, while the database rejects
 * it for a write conflict. `operation` must be safe to repeat: a whole transaction is,
 * because an aborted one wrote nothing. */
export async function withWriteConflictRetry<T>(
  operation: () => Promise<T>,
  busy: () => Error = aiUsageBusy,
): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isWriteConflict(error)) throw error;
      if (attempt >= MAX_ATTEMPTS) throw busy();
      const delay = BASE_DELAY_MS * 2 ** (attempt - 1) * (1 + Math.random());
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
