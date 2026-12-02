import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { UnauthorizedAppError } from '../errors/app-error';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * Registered as the global guard (see AppModule). Every controller is
 * protected by default; only routes annotated @Public() skip verification.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }
    return super.canActivate(context);
  }

  /**
   * Phân biệt rõ nguyên nhân 401 để frontend/dev chẩn đoán (hành vi xác thực
   * không đổi — vẫn từ chối mọi yêu cầu không có token hợp lệ):
   * - AUTH_UNAUTHORIZED: không gửi token;
   * - AUTH_TOKEN_EXPIRED: token hết hạn (FE nên gọi session-refresh);
   * - AUTH_TOKEN_INVALID: token sai chữ ký/định dạng.
   */
  handleRequest<TUser>(err: unknown, user: TUser | false, info?: unknown): TUser {
    if (err instanceof UnauthorizedAppError) throw err;
    if (err || !user) {
      const name = (info as { name?: string } | undefined)?.name;
      const message = (info as { message?: string } | undefined)?.message;
      if (name === 'TokenExpiredError') {
        throw new UnauthorizedAppError(
          'AUTH_TOKEN_EXPIRED',
          'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.',
        );
      }
      if (name === 'JsonWebTokenError' || name === 'NotBeforeError') {
        throw new UnauthorizedAppError(
          'AUTH_TOKEN_INVALID',
          'Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
        );
      }
      if (message === 'No auth token' || info === undefined || !name) {
        throw new UnauthorizedAppError(
          'AUTH_UNAUTHORIZED',
          'Bạn chưa đăng nhập. Vui lòng đăng nhập để tiếp tục.',
        );
      }
      throw new UnauthorizedAppError(
        'AUTH_TOKEN_INVALID',
        'Thông tin đăng nhập không hợp lệ. Vui lòng đăng nhập lại.',
      );
    }
    return user;
  }
}
