import { NextFunction, Request, Response } from 'express';
import { ERROR_CATALOG } from '../errors/error-codes';
import { ErrorEnvelope } from './response.types';

interface BodyParserError extends Error {
  type?: string;
  status?: number;
  statusCode?: number;
}

/**
 * Express error middleware đặt ngay sau json()/urlencoded(). Chỉ bắt lỗi do
 * body-parser sinh ra; mọi lỗi khác được chuyển tiếp nguyên vẹn.
 */
export function bodyParserErrorHandler(
  err: BodyParserError,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const type = err?.type;
  let code: 'INVALID_REQUEST_BODY' | 'PAYLOAD_TOO_LARGE' | undefined;
  if (type === 'entity.parse.failed' || type === 'encoding.unsupported' || type === 'charset.unsupported') {
    code = 'INVALID_REQUEST_BODY';
  } else if (type === 'entity.too.large') {
    code = 'PAYLOAD_TOO_LARGE';
  }
  if (!code) {
    next(err);
    return;
  }
  const meta = ERROR_CATALOG[code];
  const body: ErrorEnvelope = {
    success: false,
    statusCode: meta.status,
    code,
    message:
      code === 'INVALID_REQUEST_BODY'
        ? 'Nội dung yêu cầu không phải JSON hợp lệ. Vui lòng kiểm tra cú pháp (dấu ngoặc, dấu phẩy, dấu nháy).'
        : meta.message,
    errors: {},
    requestId: req.requestId ?? 'unknown',
    timestamp: new Date().toISOString(),
    path: (req.originalUrl ?? req.url ?? '').split('?')[0],
  };
  res.status(meta.status).json(body);
}
