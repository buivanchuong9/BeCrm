import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ForbiddenAppError } from '../errors/app-error';
import { defaultMessageFor } from '../errors/error-codes';
import { AuthenticatedPrincipal } from './auth.types';
import { IS_PUBLIC_KEY } from './public.decorator';
import { PORTAL_KEY } from './portal.decorator';
import { PortalId } from './portals';
import { PortalOriginService } from './portal-origin.service';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Runs right after JwtAuthGuard. A route must name the portals that may call
 * it (fail closed when it does not), and the token's portal must be one of
 * them. State-changing requests must additionally come from the origin of the
 * token's own portal; GET relies on the claim alone.
 */
@Injectable()
export class PortalGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly origins: PortalOriginService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const request = context.switchToHttp().getRequest<Request & { user: AuthenticatedPrincipal }>();
    const allowed = this.reflector.getAllAndOverride<PortalId[] | undefined>(PORTAL_KEY, targets);
    // A route with no declared portal stays closed to everyone. The demo account may use
    // either portal's routes; its writes must still come from its own portal origin.
    const portalOk =
      allowed?.includes(request.user.portal) || request.user.demoFullAccess === true;
    if (!allowed || allowed.length === 0 || !portalOk) {
      throw portalMismatch();
    }
    if (!SAFE_METHODS.has(request.method) && this.origins.fromRequest(request) !== request.user.portal) {
      throw portalMismatch();
    }
    return true;
  }
}

function portalMismatch(): ForbiddenAppError {
  return new ForbiddenAppError('PORTAL_MISMATCH', defaultMessageFor('PORTAL_MISMATCH'));
}
