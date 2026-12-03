import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfiguration } from '../../core/configuration/configuration';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { AuditService } from '../../core/audit/audit.service';
import {
  ConflictAppError,
  NotFoundAppError,
  ValidationAppError,
} from '../../core/errors/app-error';
import { PatientsRepository } from '../patients/patients.repository';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { UsersRepository, UserWithMemberships } from './users.repository';
import { RefreshSessionsRepository, DeviceContext } from './refresh-sessions.repository';
import { LoginResult } from './auth.service';
import { RegisterPatientRequest } from './dto/register-patient.dto';
import { PATIENT_PORTAL, filterMembershipsForPortal } from '../../core/security/portals';

@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersRepository,
    private readonly patients: PatientsRepository,
    private readonly refreshSessions: RefreshSessionsRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfiguration, true>,
  ) {}

  /**
   * Public patient self-registration: creates the User + its `patient`
   * membership + the Patient row atomically, then auto-logs the caller in
   * (same token-issuance path as AuthService.login) so the frontend doesn't
   * need a separate "log in right after registering" round trip.
   */
  async registerPatient(
    dto: RegisterPatientRequest,
    context: DeviceContext & { requestId?: string },
  ): Promise<LoginResult> {
    this.passwordService.assertAcceptablePassword(dto.password);
    if (new Date(`${dto.dob.slice(0, 10)}T00:00:00.000Z`).getTime() > Date.now()) {
      throw new ValidationAppError(
        [{ field: 'dob', code: 'VALIDATION_FAILED' }],
        'Ngày sinh không được ở tương lai.',
      );
    }

    const organization =
      dto.organizationId || dto.organizationCode
        ? await this.prisma.organization.findFirst({
            where: {
              ...(dto.organizationId ? { id: dto.organizationId } : {}),
              ...(dto.organizationCode ? { code: dto.organizationCode } : {}),
              status: 'active',
            },
          })
        : await this.resolveDefaultOrganization();
    if (!organization) {
      throw new NotFoundAppError('Không tìm thấy tổ chức.', 'ORGANIZATION_NOT_FOUND');
    }

    const existing = await this.users.findByEmailWithMemberships(dto.email.toLowerCase());
    if (existing) {
      throw new ConflictAppError('CONFLICT', 'Email này đã được dùng cho một tài khoản khác.');
    }

    const passwordHash = await this.passwordService.hash(dto.password);

    let userId: string;
    try {
      userId = await this.patients.createWithGeneratedCode(organization.id, async (tx, code) => {
        const user = await this.users.createWithMembership(tx, {
          email: dto.email,
          passwordHash,
          displayName: dto.displayName,
          phone: dto.phone,
          organizationId: organization.id,
          role: 'patient',
        });

        const patient = await this.patients.create(tx, {
          organizationId: organization.id,
          code,
          userId: user.id,
          name: dto.displayName,
          dob: new Date(`${dto.dob}T00:00:00.000Z`),
          gender: dto.gender,
          phone: dto.phone,
          email: dto.email.toLowerCase(),
          address: dto.address ?? null,
          bloodType: 'unknown',
        });

        await this.audit.write(
          {
            actorId: user.id,
            action: 'auth.registration.success',
            resourceType: 'user',
            resourceId: user.id,
            organizationId: organization.id,
            result: 'success',
            requestId: context.requestId ?? null,
            ip: context.ip ?? null,
            userAgent: context.userAgent ?? null,
          },
          tx,
        );
        await this.audit.write(
          {
            actorId: user.id,
            action: 'patient.created',
            resourceType: 'patient',
            resourceId: patient.id,
            patientId: patient.id,
            organizationId: organization.id,
            result: 'success',
            requestId: context.requestId ?? null,
            ip: context.ip ?? null,
            userAgent: context.userAgent ?? null,
          },
          tx,
        );

        return user.id;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictAppError('CONFLICT', 'Email này đã được dùng cho một tài khoản khác.');
      }
      throw err;
    }

    const user = await this.users.findByIdWithMemberships(userId);
    if (!user) {
      throw new NotFoundAppError('Không tìm thấy người dùng.', 'USER_NOT_FOUND');
    }
    return this.issueSession(user, context);
  }

  /** The configured default wins; without it, a sole active organization is
   * unambiguous. Patients are never asked to pick among several. */
  private async resolveDefaultOrganization() {
    const code = this.config.get('patientDefaultOrganizationCode', { infer: true });
    const preferred = code
      ? await this.prisma.organization.findFirst({ where: { code, status: 'active' } })
      : null;
    if (preferred) return preferred;

    const organizations = await this.prisma.organization.findMany({
      where: { status: 'active' },
      take: 2,
    });
    if (organizations.length !== 1) {
      throw new ValidationAppError(
        [{ field: 'organizationCode', code: 'VALIDATION_FAILED' }],
        'Hệ thống chưa cấu hình cơ sở tiếp nhận đăng ký. Vui lòng liên hệ quản trị viên.',
      );
    }
    return organizations[0];
  }

  private async issueSession(
    user: UserWithMemberships,
    context: DeviceContext & { requestId?: string },
  ): Promise<LoginResult> {
    const memberships = filterMembershipsForPortal(
      this.users.toMembershipScopes(user),
      PATIENT_PORTAL,
    );
    const accessToken = this.tokenService.signAccessToken(
      user.id,
      user.email,
      user.displayName,
      PATIENT_PORTAL,
      memberships,
    );
    const refreshToken = this.tokenService.issueRefreshToken(false);
    await this.refreshSessions.createFamily(user.id, PATIENT_PORTAL, refreshToken, context);

    return {
      portal: PATIENT_PORTAL,
      accessToken: accessToken.token,
      accessTokenExpiresInSeconds: accessToken.expiresInSeconds,
      refreshToken: refreshToken.rawToken,
      refreshTokenExpiresAt: refreshToken.expiresAt,
      user,
    };
  }
}
