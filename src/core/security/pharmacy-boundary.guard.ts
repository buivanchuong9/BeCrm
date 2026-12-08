import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ForbiddenAppError } from '../errors/app-error';
import { AuthenticatedPrincipal } from './auth.types';
import { CLINICAL_WRITE_KEY } from './clinical-write.decorator';
import { CLOSED_TO_PHARMACY_KEY } from './closed-to-pharmacy.decorator';

/** True when pharmacy is the only role the session holds. Someone who is also, say, a
 * doctor is judged by that role. */
export function isPharmacyOnly(principal: AuthenticatedPrincipal): boolean {
  return (
    principal.memberships.length > 0 &&
    principal.memberships.every((membership) => membership.role === 'pharmacist')
  );
}

/** Keeps a pharmacist out of every clinical area, reads included. */
@Injectable()
export class PharmacyBoundaryGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: AuthenticatedPrincipal }>();
    if (!request.user || !isPharmacyOnly(request.user)) return true;
    const targets = [context.getHandler(), context.getClass()];
    const clinical = [CLINICAL_WRITE_KEY, CLOSED_TO_PHARMACY_KEY].some((key) =>
      this.reflector.getAllAndOverride<boolean | undefined>(key, targets),
    );
    if (clinical) {
      throw new ForbiddenAppError('AUTH_FORBIDDEN', 'Dược sĩ chỉ được xem phiếu qua nhà thuốc.');
    }
    return true;
  }
}
