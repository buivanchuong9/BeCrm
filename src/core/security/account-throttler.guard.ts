import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/** Counts requests per signed-in account, in addition to the global per-IP limit. */
@Injectable()
export class AccountThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return `account:${req.user?.userId ?? req.ip}`;
  }

  protected generateKey(context: ExecutionContext, tracker: string, name: string): string {
    return `account-${super.generateKey(context, tracker, name)}`;
  }
}
