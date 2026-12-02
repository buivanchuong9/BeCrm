import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import { ForbiddenAppError } from '../errors/app-error';
import { AppConfiguration } from '../configuration/configuration';
import { PORTAL_IDS } from '../security/portals';
import { refreshCookieName } from '../security/portal-cookies';
import { PortalOriginService } from '../security/portal-origin.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Cookie-authenticated unsafe requests must originate from one of the two
 * portals. CORS alone does not prevent a browser from sending a cross-site
 * request, so this guard supplies the CSRF boundary for refresh/logout.
 * Which portal's cookie is read is decided from the same exact Origin.
 */
@Injectable()
export class CsrfOriginGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly portals: PortalOriginService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method) || !this.carriesRefreshCookie(request)) {
      return true;
    }
    if (this.portals.fromRequest(request) !== null) {
      return true;
    }

    throw new ForbiddenAppError(
      'AUTH_FORBIDDEN',
      'Yêu cầu từ nguồn không được tin cậy đã bị từ chối.',
    );
  }

  private carriesRefreshCookie(request: Request): boolean {
    const policy = this.config.get('auth', { infer: true });
    return PORTAL_IDS.some((portal) => Boolean(request.cookies?.[refreshCookieName(portal, policy)]));
  }
}
