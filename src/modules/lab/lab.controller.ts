import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ClinicalWrite } from '../../core/security/clinical-write.decorator';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { attachmentHeader } from '../chat/chat-document';
import { MAX_CHAT_IMAGE_BYTES } from '../chat/chat-image';
import { LabOrderActionRequest, LabOrderScanRequest, ListLabOrdersQuery } from './lab.dto';
import { LabService } from './lab.service';

type Principal = AuthenticatedPrincipal;
const tag = '[Phòng xét nghiệm] ';
const context = (req: Request) => ({
  requestId: req.headers['x-request-id'] as string | undefined,
  ip: req.ip,
});

@ApiTags('lab')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('admin')
@Controller({ path: 'lab', version: '1' })
export class LabController {
  constructor(private readonly lab: LabService) {}

  @Get('orders')
  @ApiOperation({ summary: `${tag}Phiếu chưa xong và phiếu đã trả kết quả trong ngày` })
  list(@CurrentUser() principal: Principal, @Query() query: ListLabOrdersQuery) {
    return this.lab.list(principal, query);
  }

  @Post('order-scans')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: `${tag}Quét QR phiếu khám để mở phiếu xét nghiệm` })
  scan(@CurrentUser() principal: Principal, @Body() dto: LabOrderScanRequest) {
    return this.lab.scan(principal, dto.code);
  }

  @Post('orders/:id/actions')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey({ clinical: true })
  @ApiOperation({ summary: `${tag}Tiếp nhận, xử lý, trả kết quả` })
  act(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LabOrderActionRequest,
    @Req() req: Request,
  ) {
    return this.lab.act(principal, id, dto, context(req));
  }

  @Post('orders/:id/attachments')
  @ApiOperation({
    summary: `${tag}Tải phiếu kết quả lên (PDF, JPG, PNG, tối đa 10 MB, 5 tệp mỗi phiếu)`,
  })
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
      limits: { files: 1, fileSize: MAX_CHAT_IMAGE_BYTES, fields: 0, parts: 2 },
    }),
  )
  upload(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    return this.lab.addAttachment(principal, id, file);
  }

  @Get('orders/:id/attachments/:attachmentId')
  @ApiOperation({ summary: `${tag}Tải một tệp đính kèm` })
  async download(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res() res: Response,
  ) {
    const file = await this.lab.readAttachment(principal, id, attachmentId);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Length', String(file.bytes.length));
    res.setHeader('Content-Disposition', attachmentHeader(file.fileName));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(file.bytes);
  }
}
