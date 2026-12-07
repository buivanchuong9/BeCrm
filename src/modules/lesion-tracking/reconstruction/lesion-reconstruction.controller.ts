import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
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
import {
  CreateReconstructionRequest,
  ReconstructionComparisonQuery,
  SaveViewStateRequest,
  SegmentLesionRequest,
} from './lesion-reconstruction.dto';
import { LesionReconstructionService, MAX_MASK_BYTES } from './lesion-reconstruction.service';

enum FileKind {
  model = 'model',
  mask = 'mask',
  photo = 'photo',
}

@ApiTags('lesion-reconstruction')
@ApiBearerAuth()
@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ version: '1' })
export class LesionReconstructionController {
  constructor(private readonly service: LesionReconstructionService) {}

  @Post('observations/:observationId/segmentations')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @ApiOperation({ summary: 'Propose a lesion mask from clicks/box; nothing is stored' })
  segment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('observationId', ParseUUIDPipe) observationId: string,
    @Body() dto: SegmentLesionRequest,
  ) {
    return this.service.segment(principal, observationId, dto);
  }

  @Post('observations/:observationId/reconstructions')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('mask', { limits: { fileSize: MAX_MASK_BYTES } }))
  @ApiOperation({
    summary: 'Queue a 2.5D reconstruction from an accepted mask (repeat sends return the same job)',
  })
  create(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('observationId', ParseUUIDPipe) observationId: string,
    @Body() dto: CreateReconstructionRequest,
    @UploadedFile() mask: { buffer: Buffer } | undefined,
    @Req() request: Request,
  ) {
    return this.service.create(principal, observationId, dto, mask?.buffer, {
      requestId: request.requestId,
      ip: request.ip,
      userAgent: request.header('user-agent'),
    });
  }

  @Get('lesions/:lesionId/reconstructions')
  @Header('Cache-Control', 'private, no-store')
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('lesionId', ParseUUIDPipe) lesionId: string,
  ) {
    return this.service.list(principal, lesionId);
  }

  @Get('lesions/:lesionId/reconstruction-comparison')
  @Header('Cache-Control', 'private, no-store')
  compare(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('lesionId', ParseUUIDPipe) lesionId: string,
    @Query() query: ReconstructionComparisonQuery,
  ) {
    return this.service.compare(principal, lesionId, query.previousId, query.currentId);
  }

  @Get('reconstructions/:reconstructionId')
  @Header('Cache-Control', 'private, no-store')
  get(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('reconstructionId', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(principal, id);
  }

  @Get('reconstructions/:reconstructionId/files/:kind')
  @ApiOperation({ summary: 'Stream the model, mask or source photo after an access check' })
  async file(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('reconstructionId', ParseUUIDPipe) id: string,
    @Param('kind', new ParseEnumPipe(FileKind)) kind: FileKind,
    @Res() response: Response,
  ) {
    const file = await this.service.openFile(principal, id, kind);
    response.status(HttpStatus.OK);
    response.setHeader('Content-Type', file.contentType);
    response.setHeader('Content-Length', String(file.bytes.length));
    response.setHeader('Cache-Control', 'private, no-store');
    response.end(file.bytes);
  }

  @Post('reconstructions/:reconstructionId/retry')
  @HttpCode(HttpStatus.ACCEPTED)
  retry(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('reconstructionId', ParseUUIDPipe) id: string,
  ) {
    return this.service.retry(principal, id);
  }

  @Put('reconstructions/:reconstructionId/view-state')
  @ApiOperation({ summary: 'Remember the camera pose for this visit; not a measurement' })
  saveViewState(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('reconstructionId', ParseUUIDPipe) id: string,
    @Body() dto: SaveViewStateRequest,
  ) {
    return this.service.saveViewState(principal, id, dto);
  }
}
