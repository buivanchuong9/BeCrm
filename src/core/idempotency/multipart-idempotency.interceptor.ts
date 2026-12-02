import { CallHandler, ExecutionContext, HttpStatus, NestInterceptor } from '@nestjs/common';
import { Request, Response } from 'express';
import { from, Observable, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { AppError } from '../errors/app-error';
import { AuthenticatedPrincipal } from '../security/auth.types';
import { IDEMPOTENCY_KEY_HEADER } from './idempotency.interceptor';
import { IdempotencyService } from './idempotency.service';
import { FingerprintFile, multipartFingerprint } from './multipart-fingerprint';

export type UploadRequest = Request & {
  user: AuthenticatedPrincipal;
  file?: FingerprintFile & { fieldname?: string };
  files?: Record<string, FingerprintFile[]>;
};

/** Idempotency for multipart upload routes (`@RequireIdempotencyKey({ multipart: true })`).
 * It must be listed after the file interceptor, so the key is bound to the fields and file
 * bytes. Only the status and the resource id are stored; a subclass rebuilds the response
 * from that resource, re-checking the caller's access. */
export abstract class MultipartIdempotencyInterceptor<TResult> implements NestInterceptor {
  /** Keep completed records for the clinical (7 day) retention instead of 24 hours. */
  protected readonly clinical: boolean = false;

  constructor(private readonly idempotency: IdempotencyService) {}

  protected abstract resourceId(result: TResult): string;
  protected abstract replay(request: UploadRequest, resourceId: string): Promise<TResult>;

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<UploadRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const key = request.header(IDEMPOTENCY_KEY_HEADER);
    if (!key) {
      throw new AppError(
        'IDEMPOTENCY_KEY_REQUIRED',
        'Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này.',
        HttpStatus.BAD_REQUEST,
      );
    }
    const files = request.file ? { [request.file.fieldname ?? 'file']: [request.file] } : request.files;
    const target = Object.values(request.params ?? {}).find(
      (value): value is string => typeof value === 'string' && value.length > 0,
    );

    return from(
      this.idempotency.begin(
        {
          principalId: request.user.userId,
          principalScope: 'user',
          route: `${request.method} ${request.route?.path ?? request.path}`,
          target,
          idempotencyKey: key,
          requestBody: undefined,
          fingerprint: multipartFingerprint(request.body, files),
          mismatch: () =>
            new AppError(
              'IDEMPOTENCY_PAYLOAD_MISMATCH',
              'Idempotency-Key này đã được dùng cho ảnh hoặc nội dung khác. Vui lòng tạo khóa mới.',
              HttpStatus.UNPROCESSABLE_ENTITY,
            ),
        },
        this.clinical,
      ),
    ).pipe(
      switchMap((outcome) => {
        if (outcome.kind === 'replay') {
          const { resourceId } = outcome.body as { resourceId: string };
          return from(this.replay(request, resourceId));
        }
        return next.handle().pipe(
          switchMap((result: TResult) =>
            from(
              this.idempotency.complete(outcome.recordId, response.statusCode, {
                resourceId: this.resourceId(result),
              }),
            ).pipe(map(() => result)),
          ),
          catchError((error: unknown) =>
            from(this.idempotency.fail(outcome.recordId)).pipe(
              switchMap(() => throwError(() => error)),
            ),
          ),
        );
      }),
    );
  }
}
