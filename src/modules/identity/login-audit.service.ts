import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { AuditService } from '../../core/audit/audit.service';
import { AppConfiguration } from '../../core/configuration/configuration';
import { PortalId } from '../../core/security/portals';
import { DeviceContext } from './refresh-sessions.repository';

/** Coarse reason a sign-in was refused. Recorded for operators only: the client
 * always receives the same generic credentials error. */
export type LoginFailureCategory =
  | 'invalid_origin'
  | 'unknown_account'
  | 'inactive_account'
  | 'locked'
  | 'bad_password'
  | 'portal_role_mismatch';

export interface LoginAuditInput {
  portal: PortalId | null;
  userId: string | null;
  email: string;
  category: 'success' | LoginFailureCategory;
  context: DeviceContext & { requestId?: string };
}

const ACCOUNT_REF_LENGTH = 16;

/** Writes one audit event per sign-in attempt. It never stores the raw email,
 * password, tokens or cookies: unknown accounts are only identifiable by a
 * keyed hash, which lets repeated attempts be correlated without exposing PII. */
@Injectable()
export class LoginAuditService {
  constructor(
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfiguration, true>,
  ) {}

  async record(input: LoginAuditInput): Promise<void> {
    const succeeded = input.category === 'success';
    await this.audit.write({
      actorId: input.userId,
      action: succeeded ? 'auth.login.success' : 'auth.login.failed',
      resourceType: 'user',
      resourceId: input.userId,
      result: succeeded ? 'success' : 'denied',
      reason: input.category,
      severity: succeeded ? 'info' : 'warning',
      sourceModule: 'identity',
      afterRedacted: { portal: input.portal, accountRef: this.accountRef(input.email) },
      ip: input.context.ip ?? null,
      userAgent: input.context.userAgent ?? null,
      requestId: input.context.requestId ?? null,
    });
  }

  private accountRef(email: string): string {
    const key = this.config.get('auth', { infer: true }).passwordPepper;
    return createHmac('sha256', key)
      .update(`login-audit-account:${email.toLowerCase()}`)
      .digest('hex')
      .slice(0, ACCOUNT_REF_LENGTH);
  }
}
