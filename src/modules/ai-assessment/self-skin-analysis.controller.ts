import {
  Body,
  Controller,
  ExecutionContext,
  Get,
  HttpCode,
  HttpStatus,
  Injectable,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Request } from 'express';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { SelfSkinAnalysisRequest } from './dto/self-skin-analysis.dto';
import { SelfSkinIdempotencyInterceptor } from './self-skin-idempotency.interceptor';
import { SelfSkinAnalysisService } from './self-skin-analysis.service';
import { SkinCaseFiles } from './skin-analysis-case.service';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Counts requests per signed-in account, in addition to the global per-IP limit. */
@Injectable()
export class AccountThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    return `account:${req.user?.userId ?? req.ip}`;
  }

  protected generateKey(context: ExecutionContext, tracker: string, name: string): string {
    return `account-${super.generateKey(context, tracker, name)}`;
  }
}

/** Open to every signed-in account on both portals; no role restriction by design. */
@ApiTags('ai-assessment')
@ApiBearerAuth()
@Portal('user', 'admin')
@Controller({ path: 'ai/self-skin-analyses', version: '1' })
export class SelfSkinAnalysisController {
  constructor(private readonly analyses: SelfSkinAnalysisService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey({ multipart: true })
  @UseGuards(AccountThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Tự phân tích da bằng AI cho chính tài khoản (không phải chẩn đoán)',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['closeup', 'bodyRegion'],
      properties: {
        overview: { type: 'string', format: 'binary' },
        closeup: { type: 'string', format: 'binary' },
        alternate: { type: 'string', format: 'binary' },
        bodyRegion: { type: 'string', maxLength: 100 },
        durationDays: { type: 'integer', minimum: 0, maximum: 36_500 },
        symptoms: { type: 'string', description: 'JSON string array' },
        note: { type: 'string', maxLength: 500 },
      },
    },
  })
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'overview', maxCount: 1 },
        { name: 'closeup', maxCount: 1 },
        { name: 'alternate', maxCount: 1 },
      ],
      { limits: { files: 3, fileSize: MAX_IMAGE_BYTES, fields: 4, parts: 7 } },
    ),
    // Order matters: the upload must be parsed before its content can be hashed.
    SelfSkinIdempotencyInterceptor,
  )
  analyze(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @UploadedFiles() files: SkinCaseFiles,
    @Body() dto: SelfSkinAnalysisRequest,
    @Req() req: Request,
  ) {
    return this.analyses.analyze(principal, files ?? {}, dto, {
      requestId: req.requestId,
      ip: req.ip,
      userAgent: req.header('user-agent'),
    });
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách ca tự phân tích của tài khoản đang đăng nhập' })
  list(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.analyses.list(principal);
  }

  @Get(':caseId')
  @ApiOperation({ summary: 'Chi tiết một ca tự phân tích của chính tài khoản' })
  detail(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('caseId', ParseUUIDPipe) caseId: string,
  ) {
    return this.analyses.detail(principal, caseId);
  }
}
