import {
  Body,
  Controller,
  Get,
  Header,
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
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthenticatedPrincipal } from '../../../core/security/auth.types';
import { ClinicalWrite } from '../../../core/security/clinical-write.decorator';
import { CurrentUser } from '../../../core/security/current-user.decorator';
import { Portal } from '../../../core/security/portal.decorator';
import { SegmentLesionRequest } from '../reconstruction/lesion-reconstruction.dto';
import {
  CreateMeasurementRequest,
  MeasurementSeriesQuery,
  PreviewMeasurementRequest,
} from './lesion-measurement.dto';
import { LesionMeasurementService, MAX_MASK_BYTES } from './lesion-measurement.service';

const maskUpload = () => FileInterceptor('mask', { limits: { fileSize: MAX_MASK_BYTES } });

@ApiTags('lesion-measurement')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ version: '1' })
export class LesionMeasurementController {
  constructor(private readonly service: LesionMeasurementService) {}

  @Post('observations/:observationId/measurement-segmentations')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @ApiOperation({ summary: 'Propose a lesion mask for measuring; nothing is stored' })
  segment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('observationId', ParseUUIDPipe) observationId: string,
    @Body() dto: SegmentLesionRequest,
  ) {
    return this.service.segment(principal, observationId, dto);
  }

  @Post('observations/:observationId/measurement-previews')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(maskUpload())
  @ApiOperation({ summary: 'Measure an accepted mask for review; nothing is stored' })
  preview(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('observationId', ParseUUIDPipe) observationId: string,
    @Body() dto: PreviewMeasurementRequest,
    @UploadedFile() mask: { buffer: Buffer } | undefined,
  ) {
    return this.service.preview(principal, observationId, dto, mask?.buffer);
  }

  @Post('observations/:observationId/measurements')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(maskUpload())
  @ApiOperation({ summary: 'Store a new measurement revision of an accepted mask' })
  create(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('observationId', ParseUUIDPipe) observationId: string,
    @Body() dto: CreateMeasurementRequest,
    @UploadedFile() mask: { buffer: Buffer } | undefined,
    @Req() request: Request,
  ) {
    return this.service.create(principal, observationId, dto, mask?.buffer, contextOf(request));
  }

  @Get('lesions/:lesionId/measurements')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Measurement history of a lesion compared with a baseline visit' })
  series(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('lesionId', ParseUUIDPipe) lesionId: string,
    @Query() query: MeasurementSeriesQuery,
  ) {
    return this.service.series(principal, lesionId, query.baselineObservationId);
  }

  @Post('measurements/:measurementId/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assigned doctor confirms a measurement and its mask' })
  confirm(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('measurementId', ParseUUIDPipe) id: string,
    @Req() request: Request,
  ) {
    return this.service.confirm(principal, id, contextOf(request));
  }

  @Get('measurements/:measurementId/mask')
  @ApiOperation({ summary: 'Stream the measured mask after an access check' })
  async mask(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('measurementId', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ) {
    const file = await this.service.openMask(principal, id);
    response.status(HttpStatus.OK);
    response.setHeader('Content-Type', file.contentType);
    response.setHeader('Content-Length', String(file.bytes.length));
    response.setHeader('Cache-Control', 'private, no-store');
    response.end(file.bytes);
  }
}

function contextOf(request: Request) {
  return {
    requestId: request.requestId,
    ip: request.ip,
    userAgent: request.header('user-agent'),
  };
}
