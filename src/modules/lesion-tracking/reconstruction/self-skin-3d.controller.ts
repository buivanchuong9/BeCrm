import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AccountThrottlerGuard } from '../../../core/security/account-throttler.guard';
import { Portal } from '../../../core/security/portal.decorator';
import { SelfSkin3dSegmentRequest } from './self-skin-3d.dto';
import { SelfSkin3dFiles, SelfSkin3dService } from './self-skin-3d.service';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const upload = (fields: string[]) =>
  FileFieldsInterceptor(
    fields.map((name) => ({ name, maxCount: 1 })),
    { limits: { files: fields.length, fileSize: MAX_IMAGE_BYTES, fields: 1, parts: 3 } },
  );

const binary = { type: 'string', format: 'binary' };

/** 3D view of a photo the signed-in account is looking at. Nothing is stored. */
@ApiTags('ai-assessment')
@ApiBearerAuth()
@Portal('user', 'admin')
@UseGuards(AccountThrottlerGuard)
@Controller({ path: 'ai/self-skin-3d', version: '1' })
export class SelfSkin3dController {
  constructor(private readonly service: SelfSkin3dService) {}

  @Post('segmentations')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @ApiOperation({ summary: 'Đề xuất vùng tổn thương trên một ảnh, không lưu' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo'],
      properties: {
        photo: binary,
        points: { type: 'string', description: 'JSON [{x,y,label}], toạ độ 0–1' },
        box: { type: 'string', description: 'JSON [x0,y0,x1,y1], toạ độ 0–1' },
      },
    },
  })
  @UseInterceptors(upload(['photo']))
  segment(@UploadedFiles() files: SelfSkin3dFiles, @Body() dto: SelfSkin3dSegmentRequest) {
    return this.service.segment(files ?? {}, dto.points, dto.box);
  }

  @Post('models')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Dựng bề mặt 2.5D (GLB) từ ảnh và mask, không lưu' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['photo', 'mask'],
      properties: { photo: binary, mask: binary },
    },
  })
  @UseInterceptors(upload(['photo', 'mask']))
  build(@UploadedFiles() files: SelfSkin3dFiles) {
    return this.service.build(files ?? {});
  }
}
