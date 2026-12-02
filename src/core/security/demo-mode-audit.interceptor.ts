import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { from, Observable } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { AuditService } from '../audit/audit.service';
import { AppConfiguration } from '../configuration/configuration';
import { AuthenticatedPrincipal } from './auth.types';
import { hasDemoFullAccess } from './demo-mode';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Records every write made with demo full access, before it runs: if the record cannot be
 * written the write does not happen. Also warns once at startup while the mode is on. */
@Injectable()
export class DemoModeAuditInterceptor implements NestInterceptor, OnModuleInit {
  private readonly logger = new Logger('DemoMode');

  constructor(
    private readonly audit: AuditService,
    private readonly config: ConfigService<AppConfiguration, true>,
  ) {}

  onModuleInit(): void {
    if (this.config.get('demoMode', { infer: true }).superAdminFullAccess) {
      this.logger.warn(
        'DEMO_SUPER_ADMIN_FULL_ACCESS is ON: one super administrator account has full staff access on the admin portal, including clinical writes. Turn it off outside demos.',
      );
    }
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedPrincipal }>();
    const principal = request.user;
    if (!principal || !hasDemoFullAccess(principal) || SAFE_METHODS.has(request.method)) {
      return next.handle();
    }
    return from(
      this.audit.write({
        actorId: principal.userId,
        action: 'demo_mode.super_admin_write',
        resourceType: 'http_route',
        requestId: request.requestId ?? null,
        ip: request.ip ?? null,
        userAgent: request.header('user-agent') ?? null,
        result: 'success',
        sourceModule: 'demo-mode',
        afterRedacted: {
          demoMode: true,
          route: `${request.method} ${request.route?.path ?? request.path}`,
          params: { ...request.params },
        },
      }),
    ).pipe(switchMap(() => next.handle()));
  }
}
