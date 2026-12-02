import { Injectable } from '@nestjs/common';
import { IdempotencyService } from '../../core/idempotency/idempotency.service';
import {
  MultipartIdempotencyInterceptor,
  UploadRequest,
} from '../../core/idempotency/multipart-idempotency.interceptor';
import { SkinAnalysisCaseService } from './skin-analysis-case.service';

type Result = { data: { caseId: string } };

@Injectable()
export class SkinCaseIdempotencyInterceptor extends MultipartIdempotencyInterceptor<Result> {
  protected readonly clinical = true;

  constructor(
    idempotency: IdempotencyService,
    private readonly cases: SkinAnalysisCaseService,
  ) {
    super(idempotency);
  }

  protected resourceId(result: Result): string {
    return result.data.caseId;
  }

  protected replay(request: UploadRequest, caseId: string): Promise<Result> {
    return this.cases.replayResult(request.user, caseId);
  }
}
