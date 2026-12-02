import { HttpException, HttpStatus } from '@nestjs/common';
import { ERROR_CATALOG, ErrorCode, isRegisteredErrorCode } from './error-codes';

export interface AppErrorDetail {
  field?: string;
  code: string;
  message?: string;
}

/**
 * Every deliberate domain/authorization/validation failure must be thrown as an
 * AppError (or a subclass) so the global filter can emit the stable {code,message}
 * contract instead of leaking a framework/Prisma/SQL error shape.
 */
export class AppError extends HttpException {
  constructor(
    public readonly code: ErrorCode | string,
    message: string,
    status?: HttpStatus,
    public readonly details: AppErrorDetail[] = [],
  ) {
    // Mã đã đăng ký trong ERROR_CATALOG tự dùng HTTP status chuẩn của nó.
    super(
      { code, message, details },
      status ?? (isRegisteredErrorCode(code) ? ERROR_CATALOG[code].status : HttpStatus.BAD_REQUEST),
    );
  }
}

export class NotFoundAppError extends AppError {
  /** `code` mặc định RESOURCE_NOT_FOUND; truyền mã riêng (vd. PATIENT_NOT_FOUND) khi FE cần phân biệt. */
  constructor(message = 'Không tìm thấy dữ liệu được yêu cầu.', code: ErrorCode = 'RESOURCE_NOT_FOUND') {
    super(code, message, HttpStatus.NOT_FOUND);
  }
}

export class ConflictAppError extends AppError {
  constructor(code: ErrorCode | string, message: string) {
    super(code, message, HttpStatus.CONFLICT);
  }
}

export class ForbiddenAppError extends AppError {
  constructor(code: ErrorCode | string, message = 'Forbidden') {
    super(code, message, HttpStatus.FORBIDDEN);
  }
}

export class UnauthorizedAppError extends AppError {
  constructor(code: ErrorCode | string, message = 'Unauthorized') {
    super(code, message, HttpStatus.UNAUTHORIZED);
  }
}

export class ValidationAppError extends AppError {
  constructor(
    details: AppErrorDetail[],
    message = 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại.',
  ) {
    super('VALIDATION_ERROR', message, HttpStatus.BAD_REQUEST, details);
  }
}
