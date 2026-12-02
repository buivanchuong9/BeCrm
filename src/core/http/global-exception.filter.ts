import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { AppError } from '../errors/app-error';
import { defaultMessageFor } from '../errors/error-codes';
import { ErrorEnvelope } from './response.types';
import { viMessageForDetailCode } from './validation-messages';

interface ErrorDetail {
  field?: string;
  code: string;
  message?: string;
}

interface ResolvedError {
  status: number;
  code: string;
  message: string;
  details: ErrorDetail[];
}

/**
 * Điểm duy nhất biến mọi lỗi (AppError, HttpException của NestJS, lỗi Prisma,
 * lỗi không xác định) thành hợp đồng lỗi thống nhất
 * { success, statusCode, code, message, errors, requestId, timestamp, path }.
 *
 * - `message` luôn là tiếng Việt, dùng được trực tiếp để hiển thị.
 * - `code` là mã ổn định (xem error-codes.ts) để frontend rẽ nhánh.
 * - Không bao giờ trả stack trace, SQL, tên bảng/cột nội bộ hay chi tiết hạ tầng;
 *   chi tiết kỹ thuật chỉ được ghi vào log phía máy chủ.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const requestId = request.requestId ?? 'unknown';
    // Bỏ query string: có thể chứa token (vd. SSE ?token=) hoặc dữ liệu nhạy cảm.
    const path = (request.originalUrl ?? request.url ?? '').split('?')[0];

    const { status, code, message, details } = this.resolve(exception);

    const logContext = `requestId=${requestId} method=${request.method} path=${path} status=${status} code=${code} exception=${exception instanceof Error ? exception.name : typeof exception} errorMessage=${this.internalMessage(exception, message)}`;
    if (status >= 500) {
      this.logger.error(logContext, exception instanceof Error ? exception.stack : undefined);
    } else {
      this.logger.warn(logContext);
    }

    const body: ErrorEnvelope = {
      success: false,
      statusCode: status,
      code,
      message,
      errors: this.toFieldErrors(details),
      requestId,
      timestamp: new Date().toISOString(),
      path,
    };
    response.status(status).json(body);
  }

  /** Thông điệp kỹ thuật gốc, CHỈ dùng cho log nội bộ. */
  private internalMessage(exception: unknown, fallback: string): string {
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return `prisma:${exception.code}`;
    }
    if (exception instanceof Error && !(exception instanceof AppError)) {
      return exception.message.split('\n')[0].slice(0, 300);
    }
    return fallback;
  }

  resolve(exception: unknown): ResolvedError {
    if (exception instanceof AppError) {
      const body = exception.getResponse() as {
        code: string;
        message: string;
        details: ErrorDetail[];
      };
      const code = body.code === 'VALIDATION_FAILED' ? 'VALIDATION_ERROR' : body.code;
      return {
        status: exception.getStatus(),
        code,
        message: body.message || defaultMessageFor(code) || 'Yêu cầu không thể thực hiện.',
        details: body.details ?? [],
      };
    }

    if (exception instanceof HttpException) {
      return this.resolveHttpException(exception);
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.resolvePrismaKnown(exception);
    }

    if (
      exception instanceof Prisma.PrismaClientInitializationError ||
      exception instanceof Prisma.PrismaClientRustPanicError
    ) {
      return this.byCode(HttpStatus.SERVICE_UNAVAILABLE, 'DEPENDENCY_UNAVAILABLE');
    }

    // Giá trị lọt vào Prisma không đúng hình dạng schema (vd. enum không hợp lệ):
    // lỗi đầu vào, không phải lỗi máy chủ.
    if (exception instanceof Prisma.PrismaClientValidationError) {
      return {
        ...this.byCode(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR'),
        message: 'Dữ liệu gửi lên chứa giá trị không được chấp nhận. Vui lòng kiểm tra lại.',
      };
    }

    if (exception instanceof Prisma.PrismaClientUnknownRequestError) {
      return this.byCode(HttpStatus.INTERNAL_SERVER_ERROR, 'DATABASE_ERROR');
    }

    return this.byCode(HttpStatus.INTERNAL_SERVER_ERROR, 'INTERNAL_ERROR');
  }

  private byCode(status: number, code: string): ResolvedError {
    return {
      status,
      code,
      message: defaultMessageFor(code) ?? 'Yêu cầu không thể thực hiện.',
      details: [],
    };
  }

  private resolvePrismaKnown(exception: Prisma.PrismaClientKnownRequestError): ResolvedError {
    switch (exception.code) {
      case 'P2002': {
        const target = (exception.meta as { target?: unknown } | undefined)?.target;
        const details: ErrorDetail[] = Array.isArray(target)
          ? target
              .filter((t): t is string => typeof t === 'string')
              .map((t) => ({
                field: t.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()),
                code: 'DUPLICATE_RESOURCE',
                message: 'Giá trị này đã tồn tại.',
              }))
          : [];
        return { ...this.byCode(HttpStatus.CONFLICT, 'DUPLICATE_RESOURCE'), details };
      }
      case 'P2025':
        return this.byCode(HttpStatus.NOT_FOUND, 'RESOURCE_NOT_FOUND');
      case 'P2034':
        return this.byCode(HttpStatus.CONFLICT, 'CONCURRENCY_CONFLICT');
      case 'P2003':
        return {
          ...this.byCode(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR'),
          message: 'Dữ liệu tham chiếu đến một bản ghi không tồn tại hoặc không còn hợp lệ.',
        };
      case 'P2000':
      case 'P2011':
      case 'P2012':
      case 'P2019':
      case 'P2020':
      case 'P2023':
        return {
          ...this.byCode(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR'),
          message: 'Dữ liệu gửi lên chứa giá trị không được chấp nhận. Vui lòng kiểm tra lại.',
        };
      case 'P1001':
      case 'P1002':
      case 'P1008':
      case 'P1017':
      case 'P2024':
        return this.byCode(HttpStatus.SERVICE_UNAVAILABLE, 'DEPENDENCY_UNAVAILABLE');
      default:
        return this.byCode(HttpStatus.INTERNAL_SERVER_ERROR, 'DATABASE_ERROR');
    }
  }

  private resolveHttpException(exception: HttpException): ResolvedError {
    const status = exception.getStatus();
    const raw = exception.getResponse();
    const rawMessage =
      typeof raw === 'string'
        ? raw
        : ((raw as { message?: string | string[] }).message ?? exception.message);
    const text = Array.isArray(rawMessage) ? rawMessage.join('; ') : String(rawMessage);

    // Đường dẫn không tồn tại: "Cannot GET /api/v1/xyz".
    if (status === HttpStatus.NOT_FOUND && /^Cannot (GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD) /.test(text)) {
      return this.byCode(HttpStatus.NOT_FOUND, 'ROUTE_NOT_FOUND');
    }

    // Pipe tham số đường dẫn: "Validation failed (uuid is expected)".
    const pipe = /^Validation failed \((.+) is expected\)$/.exec(text);
    if (status === HttpStatus.BAD_REQUEST && pipe) {
      const expected: Record<string, string> = {
        uuid: 'mã định danh (UUID) hợp lệ',
        'numeric string': 'số',
        'boolean string': 'true hoặc false',
        'enum string': 'một giá trị nằm trong danh sách cho phép',
      };
      return {
        ...this.byCode(HttpStatus.BAD_REQUEST, 'INVALID_REQUEST_PARAMETER'),
        message: `Tham số trên đường dẫn không hợp lệ: cần ${expected[pipe[1]] ?? pipe[1]}.`,
      };
    }

    if (status === HttpStatus.PAYLOAD_TOO_LARGE) {
      return this.byCode(status, 'PAYLOAD_TOO_LARGE');
    }

    if (status === HttpStatus.BAD_REQUEST) {
      return this.byCode(status, 'INVALID_REQUEST_BODY');
    }

    return this.byCode(status, this.httpStatusToCode(status));
  }

  private httpStatusToCode(status: number): string {
    switch (status) {
      case HttpStatus.UNPROCESSABLE_ENTITY:
        return 'VALIDATION_ERROR';
      case HttpStatus.UNAUTHORIZED:
        return 'AUTH_UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'AUTH_FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'RESOURCE_NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMITED';
      case HttpStatus.METHOD_NOT_ALLOWED:
        return 'METHOD_NOT_ALLOWED';
      case HttpStatus.UNSUPPORTED_MEDIA_TYPE:
        return 'UNSUPPORTED_MEDIA_TYPE';
      case HttpStatus.SERVICE_UNAVAILABLE:
        return 'DEPENDENCY_UNAVAILABLE';
      default:
        return status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR';
    }
  }

  private toFieldErrors(details: ErrorDetail[]): Record<string, string> {
    return details.reduce<Record<string, string>>((errors, detail) => {
      if (
        detail.field &&
        (errors[detail.field] === undefined || /required|bắt buộc/i.test(detail.message ?? ''))
      ) {
        errors[detail.field] = detail.message ?? viMessageForDetailCode(detail.code);
      }
      return errors;
    }, {});
  }
}
