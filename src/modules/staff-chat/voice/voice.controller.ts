import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { CurrentUser } from '../../../core/security/current-user.decorator';
import { Portal } from '../../../core/security/portal.decorator';
import { CHAT_SYNC_LIMIT } from '../../chat/chat-rate';
import { VoiceService } from './voice.service';

/** A minute of 16 kHz mono PCM is under 2 MB. */
export const MAX_VOICE_BYTES = 2 * 1024 * 1024;

/**
 * Per signed-in account only. A plain route limit would also lower the global per-address
 * one, and a whole hospital behind one address would share these ten.
 */
const VOICE_LIMIT = {
  default: {
    limit: 10,
    ttl: 60_000,
    getTracker: (req: Record<string, any>) => `account:${req.user?.userId ?? req.ip}`,
  },
};

@ApiTags('staff-groups')
@ApiBearerAuth()
@Portal('admin')
@Controller({ path: 'staff-groups', version: '1' })
export class VoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Get('voice/status')
  @Throttle(CHAT_SYNC_LIMIT)
  @ApiOperation({ summary: 'Nhập tin nhắn nội bộ bằng giọng nói đã được bật hay chưa' })
  status() {
    return { enabled: this.voice.enabled };
  }

  // Not idempotent on purpose: the stored replay would be a copy of what was said.
  @Post(':groupId/voice/transcriptions')
  @HttpCode(HttpStatus.OK)
  @Throttle(VOICE_LIMIT)
  @ApiOperation({ summary: 'Chuyển lời nói thành chữ cho ô soạn tin; không lưu, không gửi tin' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  // No `dest`/`storage`: the upload stays in memory and is never written to disk.
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fileSize: MAX_VOICE_BYTES, fields: 0, parts: 2 },
    }),
  )
  transcribe(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @UploadedFile() file: { buffer: Buffer } | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    // A caller who gave up must not keep a place in the queue.
    const gone = new AbortController();
    res.once('close', () => {
      if (!res.writableFinished) gone.abort();
    });
    return this.voice.transcribe(principal, groupId, file?.buffer, gone.signal);
  }
}
