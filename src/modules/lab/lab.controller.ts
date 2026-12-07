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
import {
  AmendLabResultRequest,
  LabResultRequest,
  LabSummaryQuery,
  LabVersionRequest,
  ListLabTestsQuery,
  RejectLabTestRequest,
} from './lab.dto';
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

  @Get('tests')
  @ApiOperation({ summary: `${tag}Danh sách xét nghiệm theo trạng thái` })
  list(@CurrentUser() principal: Principal, @Query() query: ListLabTestsQuery) {
    return this.lab.list(principal, query);
  }

  @Get('summary')
  @ApiOperation({ summary: `${tag}Số liệu tổng quan` })
  summary(@CurrentUser() principal: Principal, @Query() query: LabSummaryQuery) {
    return this.lab.summary(principal, query.date);
  }

  @Get('tests/by-sample/:sampleCode')
  @ApiOperation({ summary: `${tag}Tìm xét nghiệm theo mã mẫu` })
  bySample(@CurrentUser() principal: Principal, @Param('sampleCode') sampleCode: string) {
    return this.lab.bySample(principal, sampleCode);
  }

  @Post('tests/:id/collect')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey({ clinical: true })
  @ApiOperation({ summary: `${tag}Lấy mẫu` })
  collect(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LabVersionRequest,
    @Req() req: Request,
  ) {
    return this.lab.collect(principal, id, dto.version, context(req));
  }

  @Post('tests/:id/reject')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey({ clinical: true })
  @ApiOperation({ summary: `${tag}Báo mẫu hỏng` })
  reject(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectLabTestRequest,
    @Req() req: Request,
  ) {
    return this.lab.reject(principal, id, dto, context(req));
  }

  @Post('tests/:id/result')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey({ clinical: true })
  @ApiOperation({ summary: `${tag}Nhập kết quả và gửi bác sĩ` })
  record(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LabResultRequest,
    @Req() req: Request,
  ) {
    return this.lab.record(principal, id, dto, context(req));
  }

  @Post('tests/:id/result/amendments')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey({ clinical: true })
  @ApiOperation({ summary: `${tag}Sửa kết quả đã gửi, giữ nguyên bản cũ` })
  amend(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AmendLabResultRequest,
    @Req() req: Request,
  ) {
    return this.lab.amend(principal, id, dto, context(req));
  }

  @Post('tests/:id/attachments')
  @ApiOperation({ summary: `${tag}Tải tệp đính kèm kết quả (PDF, JPG, PNG, tối đa 10 MB)` })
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

  @Get('tests/:id/attachments/:attachmentId')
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
