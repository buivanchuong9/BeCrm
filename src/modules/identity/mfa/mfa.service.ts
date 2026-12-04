import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../core/database/prisma.service';
import { AuditService } from '../../../core/audit/audit.service';
import {
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
} from '../../../core/errors/app-error';
import { AppConfiguration } from '../../../core/configuration/configuration';
import { decryptMfaSecret, encryptMfaSecret } from './mfa-crypto.util';
import { buildOtpAuthUri, generateBase32Secret, matchTotpStep, verifyTotp } from './totp.util';

export interface RequestContext {
  requestId?: string;
  ip?: string;
  userAgent?: string;
}

/**
 * TOTP (RFC 6238) MFA — the permission model requires each of the 4 platform
 * Owners to carry "MFA riêng" (their own, independent MFA), and break-glass
 * access explicitly gates on a live MFA verification step. Any user may
 * enroll; only Owners are ever *required* to have it (enforced at the
 * break-glass/dangerous-action call sites, not here).
 */
@Injectable()
export class MfaService {
  private readonly fieldEncryptionKey: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    config: ConfigService<AppConfiguration, true>,
  ) {
    this.fieldEncryptionKey = config.get('auth', { infer: true }).fieldEncryptionKey;
  }

  /** Step 1: generate a secret and return it (+ otpauth:// URI for a QR
   * code) but do NOT enable MFA yet — `confirmEnrollment` must prove the
   * user actually captured it correctly before it takes effect. */
  async beginEnrollment(userId: string, email: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    if (user.mfaEnabled) {
      throw new ConflictAppError('MFA_ALREADY_ENABLED', 'Tài khoản đã bật xác thực hai bước.');
    }
    const secret = generateBase32Secret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecretEnc: encryptMfaSecret(secret, this.fieldEncryptionKey) },
    });
    return {
      secret,
      otpAuthUri: buildOtpAuthUri({ secret, accountEmail: email, issuer: 'DermaHealth' }),
    };
  }

  async confirmEnrollment(userId: string, code: string, context: RequestContext): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    if (user.mfaEnabled) {
      throw new ConflictAppError('MFA_ALREADY_ENABLED', 'Tài khoản đã bật xác thực hai bước.');
    }
    if (!user.mfaSecretEnc) {
      throw new ConflictAppError(
        'MFA_ENROLLMENT_NOT_STARTED',
        'Vui lòng bắt đầu đăng ký xác thực hai bước trước.',
      );
    }
    const secret = decryptMfaSecret(user.mfaSecretEnc, this.fieldEncryptionKey);
    if (!verifyTotp(secret, code)) {
      throw new ForbiddenAppError('MFA_INVALID_CODE', 'Mã xác thực không đúng.');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true, version: { increment: 1 } },
    });
    await this.audit.write({
      actorId: userId,
      action: 'auth.mfa_enabled',
      resourceType: 'user',
      resourceId: userId,
      result: 'success',
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
    });
  }

  async disable(userId: string, code: string, context: RequestContext): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    if (!user.mfaEnabled || !user.mfaSecretEnc) {
      throw new ForbiddenAppError('MFA_NOT_ENABLED', 'Tài khoản chưa bật xác thực hai bước.');
    }
    const secret = decryptMfaSecret(user.mfaSecretEnc, this.fieldEncryptionKey);
    if (!verifyTotp(secret, code)) {
      throw new ForbiddenAppError('MFA_INVALID_CODE', 'Mã xác thực không đúng.');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecretEnc: null, version: { increment: 1 } },
    });
    await this.audit.write({
      actorId: userId,
      action: 'auth.mfa_disabled',
      resourceType: 'user',
      resourceId: userId,
      result: 'success',
      requestId: context.requestId ?? null,
      ip: context.ip ?? null,
      userAgent: context.userAgent ?? null,
    });
  }

  /** Used by BreakGlassService / DangerousActionsService to gate a
   * sensitive action on a live TOTP code without exposing the secret to the
   * caller. Throws MFA_NOT_ENABLED rather than silently passing — an Owner
   * without MFA enrolled cannot use break-glass or approve a dangerous
   * action at all. */
  async assertValidCode(userId: string, code: string | undefined): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.mfaEnabled || !user.mfaSecretEnc) {
      throw new ForbiddenAppError(
        'MFA_NOT_ENABLED',
        'Cần bật xác thực hai bước trước khi thực hiện thao tác này.',
      );
    }
    if (!code || !verifyTotp(decryptMfaSecret(user.mfaSecretEnc, this.fieldEncryptionKey), code)) {
      throw new ForbiddenAppError(
        'MFA_INVALID_CODE',
        'Mã xác thực hai bước không đúng hoặc bị thiếu.',
      );
    }
  }

  /** Like `assertValidCode`, but a code (and any older one) is accepted only once. */
  async consumeCode(userId: string, code: string): Promise<void> {
    await this.assertValidCode(userId, code);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const secret = decryptMfaSecret(user.mfaSecretEnc!, this.fieldEncryptionKey);
    const step = matchTotpStep(secret, code)!;
    // Conditional write: two requests with the same code cannot both succeed.
    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, OR: [{ mfaLastStep: null }, { mfaLastStep: { lt: step } }] },
      data: { mfaLastStep: step },
    });
    if (!count) {
      throw new ForbiddenAppError('MFA_INVALID_CODE', 'Mã này đã được dùng. Vui lòng chờ mã mới.');
    }
  }
}
