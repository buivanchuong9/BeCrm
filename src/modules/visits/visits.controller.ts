import { ClosedToPharmacy } from '../../core/security/closed-to-pharmacy.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { Request, Response } from 'express';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ClinicalWrite } from '../../core/security/clinical-write.decorator';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { Portal } from '../../core/security/portal.decorator';
import { attachmentHeader } from '../chat/chat-document';
import { MAX_CHAT_IMAGE_BYTES } from '../chat/chat-image';
import { ClinicRoomsService } from './clinic-rooms.service';
import { VisitRealtimeService } from './visit-realtime.service';
import {
  CreateRoomRequest,
  CreateShiftRequest,
  ListShiftsQuery,
  ListVisitsQuery,
  UpdateRoomRequest,
  VisitActionRequest,
  VisitAttachmentRequest,
  VisitScanRequest,
} from './visits.dto';
import { VisitsService } from './visits.service';

type Principal = AuthenticatedPrincipal;
const tag = '[v2.9.10 NEW] ';

@ApiTags('visits')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ path: 'visits', version: '1' })
export class VisitsController {
  constructor(
    private readonly visits: VisitsService,
    private readonly realtime: VisitRealtimeService,
  ) {}

  @Get()
  @ApiOperation({ summary: `${tag}Lượt khám trong ngày, theo thứ tự gọi` })
  list(@CurrentUser() principal: Principal, @Query() query: ListVisitsQuery) {
    return this.visits.list(principal, query);
  }

  @Get(':appointmentId')
  @ApiOperation({ summary: `${tag}Chi tiết lượt khám và thao tác được phép` })
  detail(@CurrentUser() principal: Principal, @Param('appointmentId', ParseUUIDPipe) id: string) {
    return this.visits.detail(principal, id);
  }

  @Get(':appointmentId/events')
  @ApiOperation({ summary: `${tag}Luồng sự kiện (SSE): phiếu khám vừa thay đổi` })
  @ApiProduces('text/event-stream')
  async events(
    @CurrentUser() principal: Principal,
    @Param('appointmentId', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    await this.visits.assertMaySee(principal, id);
    await this.realtime.open(id, principal.userId, res);
  }

  @Post(':appointmentId/actions')
  @HttpCode(HttpStatus.OK)
  @RequireIdempotencyKey({ clinical: true })
  @ApiOperation({ summary: `${tag}Chuyển trạng thái lượt khám` })
  act(
    @CurrentUser() principal: Principal,
    @Param('appointmentId', ParseUUIDPipe) id: string,
    @Body() dto: VisitActionRequest,
    @Req() req: Request,
  ) {
    return this.visits.act(principal, id, dto, {
      requestId: req.headers['x-request-id'] as string | undefined,
      ip: req.ip,
    });
  }

  @Post(':appointmentId/attachments')
  @ApiOperation({ summary: `${tag}Tải ảnh bệnh hoặc bản ký giấy, tối đa 10 MB` })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['kind', 'file'],
      properties: {
        kind: { type: 'string', enum: ['photo', 'signed_scan'] },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fileSize: MAX_CHAT_IMAGE_BYTES, fields: 1, parts: 3 },
    }),
  )
  upload(
    @CurrentUser() principal: Principal,
    @Param('appointmentId', ParseUUIDPipe) id: string,
    @Body() dto: VisitAttachmentRequest,
    @UploadedFile() file: { buffer: Buffer; originalname?: string } | undefined,
  ) {
    return this.visits.addAttachment(principal, id, dto.kind, file);
  }

  @Get(':appointmentId/attachments/:attachmentId')
  @ApiOperation({ summary: `${tag}Tải một tệp của lượt khám` })
  async download(
    @CurrentUser() principal: Principal,
    @Param('appointmentId', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Res() res: Response,
  ) {
    const file = await this.visits.readAttachment(principal, id, attachmentId);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Length', String(file.bytes.length));
    res.setHeader('Content-Disposition', attachmentHeader(file.fileName));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(file.bytes);
  }
}

@ApiTags('visits')
@ApiBearerAuth()
@Portal('admin')
@ClosedToPharmacy()
@Controller({ path: 'visit-scans', version: '1' })
export class VisitScansController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: `${tag}Quét QR để mở phiếu khám, không đổi dữ liệu` })
  scan(@CurrentUser() principal: Principal, @Body() dto: VisitScanRequest) {
    return this.visits.scan(principal, dto.code);
  }
}

@ApiTags('clinic-rooms')
@ApiBearerAuth()
@Portal('admin')
@Controller({ path: 'clinic-rooms', version: '1' })
export class ClinicRoomsController {
  constructor(private readonly rooms: ClinicRoomsService) {}

  @Get()
  @ApiOperation({ summary: `${tag}Danh sách phòng khám` })
  list(@CurrentUser() principal: Principal) {
    return this.rooms.rooms(principal);
  }

  @Post()
  @ApiOperation({ summary: `${tag}Thêm phòng` })
  create(@CurrentUser() principal: Principal, @Body() dto: CreateRoomRequest) {
    return this.rooms.createRoom(principal, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: `${tag}Đổi tên hoặc ngừng dùng phòng` })
  update(
    @CurrentUser() principal: Principal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoomRequest,
  ) {
    return this.rooms.updateRoom(principal, id, dto);
  }
}

@ApiTags('room-shifts')
@ApiBearerAuth()
@Portal('admin')
@Controller({ path: 'room-shifts', version: '1' })
export class RoomShiftsController {
  constructor(private readonly rooms: ClinicRoomsService) {}

  @Get()
  @ApiOperation({ summary: `${tag}Ca trực trong ngày` })
  list(@CurrentUser() principal: Principal, @Query() query: ListShiftsQuery) {
    return this.rooms.shifts(principal, query.date);
  }

  @Post()
  @ApiOperation({ summary: `${tag}Xếp bác sĩ vào phòng theo ca` })
  create(@CurrentUser() principal: Principal, @Body() dto: CreateShiftRequest) {
    return this.rooms.createShift(principal, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: `${tag}Xoá ca trực` })
  async remove(@CurrentUser() principal: Principal, @Param('id', ParseUUIDPipe) id: string) {
    await this.rooms.deleteShift(principal, id);
  }
}
