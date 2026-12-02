import { CallHandler, ExecutionContext, HttpStatus, Injectable, NestInterceptor } from '@nestjs/common';
import { Request, Response } from 'express';
import { from, Observable, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { AppError } from '../../core/errors/app-error';
import { IDEMPOTENCY_KEY_HEADER } from '../../core/idempotency/idempotency.interceptor';
import { IdempotencyService } from '../../core/idempotency/idempotency.service';
import { multipartFingerprint } from '../../core/idempotency/multipart-fingerprint';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { SelfSkinAnalysisService } from './self-skin-analysis.service';

/** Idempotency for the multipart self-analysis upload. It must run after the file
 * interceptor so the key is bound to the fields and file bytes, and it stores only the
 * case id: a replay is rebuilt from the case record, so images exist nowhere else. */
@Injectable()
export class SelfSkinIdempotencyInterceptor implements NestInterceptor {
  constructor(
    private readonly idempotency: IdempotencyService,
    private readonly analyses: SelfSkinAnalysisService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<
      Request & { user: AuthenticatedPrincipal; files?: any }
    >();
    const response = context.switchToHttp().getResponse<Response>();
    const key = request.header(IDEMPOTENCY_KEY_HEADER);
    if (!key) {
      throw new AppError(
        'IDEMPOTENCY_KEY_REQUIRED',
        'Thiếu tiêu đề Idempotency-Key bắt buộc cho thao tác này.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return from(
      this.idempotency.begin(
        {
          principalId: request.user.userId,
          principalScope: 'user',
          route: `${request.method} ${request.route?.path ?? request.path}`,
          idempotencyKey: key,
          requestBody: undefined,
          fingerprint: multipartFingerprint(request.body, request.files),
          mismatch: () =>
            new AppError(
              'IDEMPOTENCY_PAYLOAD_MISMATCH',
              'Idempotency-Key này đã được dùng cho ảnh hoặc nội dung khác. Vui lòng tạo khóa mới.',
              HttpStatus.UNPROCESSABLE_ENTITY,
            ),
        },
        false,
      ),
    ).pipe(
      switchMap((outcome) => {
        if (outcome.kind === 'replay') {
          const { caseId } = outcome.body as { caseId: string };
          return from(this.analyses.detail(request.user, caseId));
        }
        return next.handle().pipe(
          switchMap((result: { data: { caseId: string } }) =>
            from(
              this.idempotency.complete(outcome.recordId, response.statusCode, {
                caseId: result.data.caseId,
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
