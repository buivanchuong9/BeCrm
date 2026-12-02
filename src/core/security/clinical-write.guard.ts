import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ForbiddenAppError } from '../errors/app-error';
import { AuthenticatedPrincipal } from './auth.types';
import { CLINICAL_WRITE_KEY } from './clinical-write.decorator';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const PLATFORM_ONLY_ROLE = 'super_administrator';

/** True when platform administration is the principal's only authority. A
 * principal that also holds a real clinical role is judged by that role's own
 * policies, which this guard does not replace. */
export function isPlatformOnly(principal: AuthenticatedPrincipal): boolean {
  return (
    principal.memberships.length > 0 &&
    principal.memberships.every((membership) => membership.role === PLATFORM_ONLY_ROLE)
  );
}

@Injectable()
export class ClinicalWriteGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedPrincipal }>();
    if (SAFE_METHODS.has(request.method) || !request.user) return true;

    const marked = this.reflector.getAllAndOverride<boolean | undefined>(CLINICAL_WRITE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (marked && isPlatformOnly(request.user)) {
      throw new ForbiddenAppError(
        'AUTH_FORBIDDEN',
        'Quản trị viên nền tảng chỉ được xem dữ liệu lâm sàng, không được tạo hoặc chỉnh sửa.',
      );
    }
    return true;
  }
}
