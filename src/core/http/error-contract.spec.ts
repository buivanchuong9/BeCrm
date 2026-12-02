import 'reflect-metadata';
import { HttpException, HttpStatus, Logger, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import { plainToInstance, Type } from 'class-transformer';
import { IsEmail, IsInt, IsOptional, IsString, IsUUID, Max, Min, validate } from 'class-validator';
import { GlobalExceptionFilter } from './global-exception.filter';
import { bodyParserErrorHandler } from './body-parser-error.handler';
import { flattenValidationErrors, summarizeValidation } from '../../bootstrap';
import { JwtAuthGuard } from '../security/jwt-auth.guard';
import {
  AppError,
  ConflictAppError,
  ForbiddenAppError,
  NotFoundAppError,
  UnauthorizedAppError,
  ValidationAppError,
} from '../errors/app-error';

const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function run(exception: unknown, url = '/api/v1/patients/abc?token=SECRET') {
  let status = 0;
  let body: any;
  const res = {
    status(s: number) {
      status = s;
      return this;
    },
    json(b: unknown) {
      body = b;
      return this;
    },
  };
  const req = { requestId: 'req-123', method: 'GET', originalUrl: url, url };
  const host = {
    switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }),
  };
  new GlobalExceptionFilter().catch(exception, host as never);
  return { status, body };
}

class QueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
  @IsEmail() email!: string;
  @IsUUID() clinicLocationId!: string;
  @IsString() name!: string;
}

describe('hợp đồng lỗi thống nhất', () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it('mọi lỗi đều có statusCode, code, message tiếng Việt, errors, requestId, timestamp, path', () => {
    const { status, body } = run(new NotFoundAppError('Không tìm thấy bệnh nhân.', 'PATIENT_NOT_FOUND'));
    expect(status).toBe(404);
    expect(body).toMatchObject({
      success: false,
      statusCode: 404,
      code: 'PATIENT_NOT_FOUND',
      message: 'Không tìm thấy bệnh nhân.',
      errors: {},
      requestId: 'req-123',
    });
    expect(body.timestamp).toMatch(ISO);
    expect(body.message).toMatch(VIETNAMESE);
  });

  it('path không chứa query string (tránh lộ token)', () => {
    const { body } = run(new ForbiddenAppError('AUTH_FORBIDDEN', 'Bạn không có quyền.'));
    expect(body.path).toBe('/api/v1/patients/abc');
    expect(JSON.stringify(body)).not.toContain('SECRET');
  });

  describe('validation DTO', () => {
    async function validateDto(plain: Record<string, unknown>) {
      const errors = await validate(plainToInstance(QueryDto, plain), {
        whitelist: true,
        forbidNonWhitelisted: true,
      });
      const details = flattenValidationErrors(errors);
      return run(new ValidationAppError(details, summarizeValidation(details)));
    }

    it('thiếu field bắt buộc → 400 VALIDATION_ERROR kèm lỗi từng field bằng tiếng Việt', async () => {
      const { status, body } = await validateDto({});
      expect(status).toBe(400);
      expect(body.code).toBe('VALIDATION_ERROR');
      expect(Object.keys(body.errors).sort()).toEqual(['clinicLocationId', 'email', 'name']);
      expect(body.errors.email).toBe('Email không đúng định dạng.');
      expect(body.errors.clinicLocationId).toBe('Phải là mã định danh (UUID) hợp lệ.');
      expect(body.message).toMatch(/^Dữ liệu gửi lên không hợp lệ: /);
    });

    it('query vượt giới hạn → thông điệp nêu rõ giá trị tối đa', async () => {
      const { body } = await validateDto({
        limit: '500',
        email: 'a@b.vn',
        clinicLocationId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        name: 'x',
      });
      expect(body.errors).toEqual({ limit: 'Giá trị phải nhỏ hơn hoặc bằng 100.' });
    });

    it('field thừa bị whitelist chặn và nói rõ', async () => {
      const { body } = await validateDto({
        email: 'a@b.vn',
        clinicLocationId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        name: 'x',
        hack: 1,
      });
      expect(body.errors).toEqual({ hack: 'Trường này không được phép gửi lên.' });
    });

    it('nhiều lỗi → thông điệp chính nêu lỗi đầu và số lỗi còn lại', async () => {
      const { body } = await validateDto({});
      expect(body.message).toMatch(/\(và 2 lỗi khác\)$/);
    });

    it('mọi thông điệp trong errors đều là tiếng Việt', async () => {
      const { body } = await validateDto({ page: '0', limit: 'abc', email: 'x', name: 5 });
      for (const m of Object.values(body.errors) as string[]) expect(m).toMatch(VIETNAMESE);
    });
  });

  it('ValidationAppError không có message theo field dùng mã chi tiết tiếng Việt', () => {
    const { body } = run(
      new ValidationAppError([{ field: 'endsAt', code: 'INVALID_RANGE' }], 'Khoảng thời gian không hợp lệ.'),
    );
    expect(body.errors).toEqual({ endsAt: 'Khoảng thời gian không hợp lệ.' });
  });

  it('tham số đường dẫn sai định dạng UUID → 400 INVALID_REQUEST_PARAMETER', () => {
    const { status, body } = run(
      new HttpException('Validation failed (uuid is expected)', HttpStatus.BAD_REQUEST),
    );
    expect(status).toBe(400);
    expect(body.code).toBe('INVALID_REQUEST_PARAMETER');
    expect(body.message).toMatch(/UUID/);
    expect(body.message).toMatch(VIETNAMESE);
  });

  it('đường dẫn không tồn tại → 404 ROUTE_NOT_FOUND (khác với không tìm thấy dữ liệu)', () => {
    const { status, body } = run(new NotFoundException('Cannot GET /api/v1/xyz'));
    expect(status).toBe(404);
    expect(body.code).toBe('ROUTE_NOT_FOUND');
    expect(body.message).toMatch(VIETNAMESE);
  });

  describe('xác thực (401)', () => {
    const guard = new JwtAuthGuard({ getAllAndOverride: () => false } as never);
    const attempt = (info?: unknown) => {
      try {
        guard.handleRequest(null, false, info);
      } catch (e) {
        return run(e);
      }
      throw new Error('không ném lỗi');
    };

    it('không gửi token → AUTH_UNAUTHORIZED', () => {
      const { status, body } = attempt({ name: 'Error', message: 'No auth token' });
      expect(status).toBe(401);
      expect(body.code).toBe('AUTH_UNAUTHORIZED');
    });

    it('token hết hạn → AUTH_TOKEN_EXPIRED', () => {
      const { status, body } = attempt({ name: 'TokenExpiredError', message: 'jwt expired' });
      expect(status).toBe(401);
      expect(body.code).toBe('AUTH_TOKEN_EXPIRED');
      expect(body.message).toMatch(VIETNAMESE);
    });

    it('token sai chữ ký → AUTH_TOKEN_INVALID và không lộ chi tiết jwt', () => {
      const { status, body } = attempt({ name: 'JsonWebTokenError', message: 'invalid signature' });
      expect(status).toBe(401);
      expect(body.code).toBe('AUTH_TOKEN_INVALID');
      expect(JSON.stringify(body)).not.toContain('signature');
    });

    it('token hợp lệ vẫn đi qua (không đổi hành vi thành công)', () => {
      expect(guard.handleRequest(null, { userId: 'u' })).toEqual({ userId: 'u' });
    });

    it('UnauthorizedAppError giữ mã do nơi ném cung cấp', () => {
      const { body } = run(new UnauthorizedAppError('AUTH_INVALID_CREDENTIALS', 'Email hoặc mật khẩu không đúng.'));
      expect(body.code).toBe('AUTH_INVALID_CREDENTIALS');
    });
  });

  describe('phân quyền (403)', () => {
    it('thiếu quyền', () => {
      const { status, body } = run(
        new ForbiddenAppError('AUTH_FORBIDDEN', 'Thao tác này yêu cầu quyền "patient.read.assigned".'),
      );
      expect(status).toBe(403);
      expect(body.code).toBe('AUTH_FORBIDDEN');
    });

    it('ngoài phạm vi bệnh nhân dùng mã riêng', () => {
      const { body } = run(
        new ForbiddenAppError('PATIENT_SCOPE_DENIED', 'Bạn không có quyền truy cập dữ liệu của bệnh nhân này.'),
      );
      expect(body.code).toBe('PATIENT_SCOPE_DENIED');
    });
  });

  describe('xung đột (409)', () => {
    it('khóa lạc quan', () => {
      const { status, body } = run(
        new ConflictAppError('OPTIMISTIC_LOCK_FAILED', 'Dữ liệu đã được người khác cập nhật.'),
      );
      expect(status).toBe(409);
      expect(body.code).toBe('OPTIMISTIC_LOCK_FAILED');
    });

    it('chuyển trạng thái không hợp lệ', () => {
      const { status, body } = run(
        new ConflictAppError('INVALID_STATE_TRANSITION', 'Không thể chuyển từ "closed" sang "checked_in".'),
      );
      expect(status).toBe(409);
      expect(body.code).toBe('INVALID_STATE_TRANSITION');
    });

    it('AppError có mã đã đăng ký tự lấy HTTP status chuẩn từ danh mục', () => {
      const { status } = run(new AppError('QR_EXPIRED', 'Mã check-in đã hết hạn.'));
      expect(status).toBe(422);
    });

    it('trùng dữ liệu (Prisma P2002) → 409 DUPLICATE_RESOURCE, chỉ nêu tên field, không lộ tên index', () => {
      const err = new Prisma.PrismaClientKnownRequestError('Unique constraint failed on users_email_key', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['email'] },
      });
      const { status, body } = run(err);
      expect(status).toBe(409);
      expect(body.code).toBe('DUPLICATE_RESOURCE');
      expect(body.errors).toEqual({ email: 'Giá trị này đã tồn tại.' });
      expect(JSON.stringify(body)).not.toContain('users_email_key');
    });

    it('xung đột giao dịch Prisma P2034 → 409 CONCURRENCY_CONFLICT', () => {
      const err = new Prisma.PrismaClientKnownRequestError('Transaction failed', {
        code: 'P2034',
        clientVersion: 'test',
      });
      const { status, body } = run(err);
      expect(status).toBe(409);
      expect(body.code).toBe('CONCURRENCY_CONFLICT');
    });
  });

  describe('lỗi hệ thống và cơ sở dữ liệu', () => {
    it('mất kết nối DB → 503 DEPENDENCY_UNAVAILABLE, không lộ host/URL', () => {
      const err = new Prisma.PrismaClientKnownRequestError(
        "Can't reach database server at `db.internal:5432`",
        { code: 'P1001', clientVersion: 'test' },
      );
      const { status, body } = run(err);
      expect(status).toBe(503);
      expect(body.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect(JSON.stringify(body)).not.toContain('db.internal');
    });

    it('lỗi DB khác → 500 DATABASE_ERROR, không lộ SQL', () => {
      const err = new Prisma.PrismaClientKnownRequestError(
        'Invalid `prisma.user.findMany()` invocation: SELECT * FROM users WHERE password = ...',
        { code: 'P2010', clientVersion: 'test' },
      );
      const { status, body } = run(err);
      expect(status).toBe(500);
      expect(body.code).toBe('DATABASE_ERROR');
      expect(JSON.stringify(body)).not.toMatch(/SELECT|password|prisma\./);
    });

    it('lỗi không xác định → 500 INTERNAL_ERROR, không lộ stack hay nội dung lỗi', () => {
      const { status, body } = run(
        new Error('ENOENT: no such file /srv/app/secrets/.env token=abc123'),
      );
      expect(status).toBe(500);
      expect(body.code).toBe('INTERNAL_ERROR');
      const text = JSON.stringify(body);
      expect(text).not.toMatch(/ENOENT|\/srv\/app|abc123|at Object/);
      expect(body.message).toMatch(VIETNAMESE);
    });

    it('lỗi 5xx được ghi log kèm stack ở phía máy chủ', () => {
      const spy = jest.spyOn(Logger.prototype, 'error');
      run(new Error('boom'));
      expect(spy).toHaveBeenCalled();
      expect(String(spy.mock.calls[0][0])).toContain('requestId=req-123');
    });

    it('giá trị sai hình dạng gửi vào Prisma → 400 chứ không phải 500', () => {
      const err = new Prisma.PrismaClientValidationError('Invalid value for enum Foo', {
        clientVersion: 'test',
      });
      const { status, body } = run(err);
      expect(status).toBe(400);
      expect(body.code).toBe('VALIDATION_ERROR');
    });
  });

  it('giới hạn tần suất → 429 RATE_LIMITED tiếng Việt', () => {
    const { status, body } = run(new ThrottlerException());
    expect(status).toBe(429);
    expect(body.code).toBe('RATE_LIMITED');
    expect(body.message).toMatch(VIETNAMESE);
  });

  describe('lỗi body-parser (JSON hỏng / quá lớn) xảy ra trước NestJS', () => {
    function parse(err: Record<string, unknown>) {
      let status = 0;
      let body: any;
      let nextCalled: unknown;
      const res = {
        status(s: number) {
          status = s;
          return this;
        },
        json(b: unknown) {
          body = b;
          return this;
        },
      };
      bodyParserErrorHandler(
        Object.assign(new Error('x'), err),
        { requestId: 'r1', originalUrl: '/api/v1/x?token=1' } as never,
        res as never,
        ((e?: unknown) => {
          nextCalled = e ?? true;
        }) as never,
      );
      return { status, body, nextCalled };
    }

    it('JSON sai cú pháp → 400 INVALID_REQUEST_BODY', () => {
      const { status, body } = parse({ type: 'entity.parse.failed' });
      expect(status).toBe(400);
      expect(body).toMatchObject({ statusCode: 400, code: 'INVALID_REQUEST_BODY', path: '/api/v1/x' });
      expect(body.message).toMatch(VIETNAMESE);
    });

    it('body quá lớn → 413 PAYLOAD_TOO_LARGE', () => {
      const { status, body } = parse({ type: 'entity.too.large' });
      expect(status).toBe(413);
      expect(body.code).toBe('PAYLOAD_TOO_LARGE');
    });

    it('lỗi khác được chuyển tiếp nguyên vẹn', () => {
      const { nextCalled } = parse({ type: 'something.else' });
      expect(nextCalled).toBeDefined();
    });
  });
});
