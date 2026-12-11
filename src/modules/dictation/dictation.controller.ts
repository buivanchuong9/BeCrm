import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AppError } from '../../core/errors/app-error';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ClinicalWrite } from '../../core/security/clinical-write.decorator';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { VisitsService } from '../visits/visits.service';
import { DictationService } from './dictation.service';

/** One minute of 16 kHz mono PCM is under 2 MB. */
export const MAX_DICTATION_BYTES = 3 * 1024 * 1024;

@ApiTags('visits')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ version: '1' })
export class DictationController {
  constructor(
    private readonly dictation: DictationService,
    private readonly visits: VisitsService,
  ) {}

  @Get('dictation')
  @ApiOperation({ summary: 'Đọc để điền phiếu đã được bật hay chưa' })
  status() {
    return { enabled: this.dictation.enabled };
  }

  // Not idempotent on purpose: the stored replay would be a copy of what was said.
  @Post('visits/:appointmentId/dictation')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Chuyển lời đọc của bác sĩ thành gợi ý điền phiếu, không lưu gì' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fileSize: MAX_DICTATION_BYTES, fields: 0, parts: 2 },
    }),
  )
  async dictate(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    // Only whoever may write the conclusion of this visit, and only while they may.
    const { data: visit } = await this.visits.detail(principal, appointmentId);
    if (!visit.allowedActions.includes('submit_conclusion')) {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        'Lượt khám không ở bước ghi kết luận của bạn.',
      );
    }
    const wav = file?.buffer;
    if (!wav || wav.subarray(0, 4).toString('latin1') !== 'RIFF') {
      throw new AppError('UNSUPPORTED_MEDIA_TYPE', 'Cần gửi một bản ghi âm định dạng WAV.');
    }
    return this.dictation.dictate(wav);
  }
}
