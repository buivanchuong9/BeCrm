import { Injectable } from '@nestjs/common';
import { IdempotencyService } from '../../core/idempotency/idempotency.service';
import {
  MultipartIdempotencyInterceptor,
  UploadRequest,
} from '../../core/idempotency/multipart-idempotency.interceptor';
import { OperationsService } from './operations.service';

type Result = { data: { fileId: string } };

@Injectable()
export class UploadIdempotencyInterceptor extends MultipartIdempotencyInterceptor<Result> {
  protected readonly clinical = true;

  constructor(
    idempotency: IdempotencyService,
    private readonly operations: OperationsService,
  ) {
    super(idempotency);
  }

  protected resourceId(result: Result): string {
    return result.data.fileId;
  }

  protected replay(request: UploadRequest, fileId: string): Promise<Result> {
    return this.operations.uploadResult(request.user, fileId);
  }
}
