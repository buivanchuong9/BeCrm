import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import type { CustomOrigin } from '@nestjs/common/interfaces/external/cors-options.interface';
import { ConfigService } from '@nestjs/config';
import { json, raw, urlencoded } from 'express';
import { ValidationError } from 'class-validator';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { GlobalExceptionFilter } from './core/http/global-exception.filter';
import { ResponseInterceptor } from './core/http/response.interceptor';
import { ValidationAppError } from './core/errors/app-error';
import { AppConfiguration } from './core/configuration/configuration';
import { RejectBlankStringsPipe } from './core/http/reject-blank-strings.pipe';
import { LoadMetricsService } from './core/metrics/load-metrics.service';
import { RequestIdMiddleware } from './core/http/request-id.middleware';
import { viMessageForConstraint } from './core/http/validation-messages';
import { bodyParserErrorHandler } from './core/http/body-parser-error.handler';

/**
 * Shared between main.ts and the e2e test harness so tests exercise the exact
 * same middleware/pipe/filter/interceptor stack as production, not a hand-rolled
 * approximation that could hide contract bugs.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService<AppConfiguration, true>);

  const requestIdMiddleware = new RequestIdMiddleware();
  const trustProxyHops = config.get('trustProxyHops', { infer: true });
  if (trustProxyHops > 0) {
    app.getHttpAdapter().getInstance().set('trust proxy', trustProxyHops);
  }
  app.use(requestIdMiddleware.use.bind(requestIdMiddleware));
  app.use(app.get(LoadMetricsService).middleware);
  app.use(helmet());
  // The media server signs the exact bytes it sends, so they are kept unparsed.
  app.use(
    '/api/v1/meeting-provider/webhooks',
    raw({ type: 'application/webhook+json', limit: '64kb' }),
  );
  app.use(json({ limit: config.get('requestBodyLimit', { infer: true }) }));
  app.use(urlencoded({ extended: true, limit: config.get('requestBodyLimit', { infer: true }) }));
  // Lỗi từ body-parser (JSON sai cú pháp, body quá lớn) phát sinh trước khi vào
  // NestJS nên không qua GlobalExceptionFilter; xử lý tại đây để vẫn đúng hợp đồng lỗi.
  app.use(bodyParserErrorHandler);
  app.use(cookieParser());
  const configuredOrigins = config.get('frontendOrigins', { infer: true });
  const allowDevelopmentLocalhost = !config.get('isProduction', { infer: true });
  const corsOrigin: CustomOrigin = (origin, callback) =>
    callback(
      null,
      !origin || isAllowedOrigin(origin, configuredOrigins, allowDevelopmentLocalhost),
    );
  app.enableCors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Accept',
      'Authorization',
      'Content-Type',
      'Idempotency-Key',
      'X-CSRF-Token',
      'X-Request-Id',
    ],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
    optionsSuccessStatus: 204,
  });

  app.setGlobalPrefix('api', { exclude: ['health/live', 'health/ready'] });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      forbidUnknownValues: true,
      exceptionFactory: (errors) => {
        const details = flattenValidationErrors(errors);
        return new ValidationAppError(details, summarizeValidation(details));
      },
    }),
    new RejectBlankStringsPipe(),
  );
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());
}

export function isAllowedOrigin(
  origin: string,
  configuredOrigins: readonly string[],
  allowDevelopmentLocalhost: boolean,
): boolean {
  if (configuredOrigins.includes(origin)) return true;
  if (!allowDevelopmentLocalhost) return false;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

export function summarizeValidation(details: Array<{ field: string; message: string }>): string {
  const first = details[0];
  if (!first) return 'Dữ liệu gửi lên không hợp lệ. Vui lòng kiểm tra lại.';
  const more = details.length > 1 ? ` (và ${details.length - 1} lỗi khác)` : '';
  return `Dữ liệu gửi lên không hợp lệ: ${first.field} — ${first.message}${more}`;
}

export function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
): Array<{ field: string; code: string; message: string }> {
  return errors.flatMap((error) => {
    const field = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.entries(error.constraints ?? {}).map(([constraint, english]) => ({
      field,
      code: 'VALIDATION_ERROR',
      message: viMessageForConstraint(constraint, english),
    }));
    return [...own, ...flattenValidationErrors(error.children ?? [], field)];
  });
}
