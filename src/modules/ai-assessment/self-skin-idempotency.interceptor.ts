import { Injectable } from '@nestjs/common';
import { IdempotencyService } from '../../core/idempotency/idempotency.service';
import {
  MultipartIdempotencyInterceptor,
  UploadRequest,
} from '../../core/idempotency/multipart-idempotency.interceptor';
import { SelfSkinAnalysisService } from './self-skin-analysis.service';

type Result = Awaited<ReturnType<SelfSkinAnalysisService['detail']>>;

@Injectable()
export class SelfSkinIdempotencyInterceptor extends MultipartIdempotencyInterceptor<Result> {
  constructor(
    idempotency: IdempotencyService,
    private readonly analyses: SelfSkinAnalysisService,
  ) {
    super(idempotency);
  }

  protected resourceId(result: Result): string {
    return result.data.caseId;
  }

  protected replay(request: UploadRequest, caseId: string): Promise<Result> {
    return this.analyses.detail(request.user, caseId);
  }
}
