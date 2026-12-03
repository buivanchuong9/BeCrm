import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiOkListEnvelope,
} from '../../core/http/api-envelope.decorator';
import { CreateClinicalOrderRequest } from './dto/create-clinical-order.dto';
import { InvalidSampleRequest } from './dto/invalid-sample.dto';
import { SubmitResultRequest } from './dto/submit-result.dto';
import { AcknowledgeCriticalResultRequest } from './dto/acknowledge-critical-result.dto';
import {
  ClinicalOrderResponseDto,
  ClinicalResultResponseDto,
} from './dto/responses/clinical-order-response.dto';
import { ClinicalOrdersService } from './clinical-orders.service';
import { Portal } from '../../core/security/portal.decorator';
import { ClinicalWrite } from '../../core/security/clinical-write.decorator';
import { RequirePermission } from '../../common/authorization/require-permission.decorator';
import { PERMISSIONS } from '../../common/authorization/permissions.catalog';

function requestContext(req: Request) {
  return { requestId: req.requestId, ip: req.ip, userAgent: req.header('user-agent') };
}

@ApiTags('clinical-orders')
@ClinicalWrite()
@Portal('admin')
@Controller({ path: 'encounters', version: '1' })
export class EncounterClinicalOrdersController {
  constructor(private readonly clinicalOrdersService: ClinicalOrdersService) {}

  @ApiCreatedEnvelope(ClinicalOrderResponseDto)
  @RequireIdempotencyKey({ clinical: true })
  @RequirePermission(PERMISSIONS.CLINICAL_ORDER_CREATE)
  @Post(':encounterId/clinical-orders')
  async create(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('encounterId', ParseUUIDPipe) encounterId: string,
    @Body() dto: CreateClinicalOrderRequest,
    @Req() req: Request,
  ) {
    return this.clinicalOrdersService.create(principal, encounterId, dto, requestContext(req));
  }

  @ApiOkListEnvelope(ClinicalOrderResponseDto)
  @Get(':encounterId/clinical-orders')
  async list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('encounterId', ParseUUIDPipe) encounterId: string,
  ) {
    return this.clinicalOrdersService.listForEncounter(principal, encounterId);
  }
}

@ApiTags('clinical-orders')
@ClinicalWrite()
@Portal('admin')
@Controller({ path: 'clinical-orders', version: '1' })
export class ClinicalOrdersController {
  constructor(private readonly clinicalOrdersService: ClinicalOrdersService) {}

  @ApiOkListEnvelope(ClinicalOrderResponseDto)
  @Get()
  async listAssigned(@CurrentUser() principal: AuthenticatedPrincipal) {
    return this.clinicalOrdersService.listAssigned(principal);
  }

  @ApiOkEnvelope(ClinicalOrderResponseDto)
  @RequirePermission(PERMISSIONS.CLINICAL_ORDER_RESULT)
  @Patch(':orderId/invalid-sample')
  async markInvalidSample(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: InvalidSampleRequest,
    @Req() req: Request,
  ) {
    return this.clinicalOrdersService.markInvalidSample(
      principal,
      orderId,
      dto,
      requestContext(req),
    );
  }

  @ApiCreatedEnvelope(ClinicalResultResponseDto)
  @RequireIdempotencyKey({ clinical: true })
  @RequirePermission(PERMISSIONS.CLINICAL_ORDER_RESULT)
  @Post(':orderId/result')
  async submitResult(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: SubmitResultRequest,
    @Req() req: Request,
  ) {
    return this.clinicalOrdersService.submitResult(principal, orderId, dto, requestContext(req));
  }

  @ApiOkEnvelope(ClinicalResultResponseDto)
  @RequireIdempotencyKey({ clinical: true })
  @Post(':orderId/result/acknowledgements')
  async acknowledgeCriticalResult(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: AcknowledgeCriticalResultRequest,
    @Req() req: Request,
  ) {
    return this.clinicalOrdersService.acknowledgeCriticalResult(
      principal,
      orderId,
      dto,
      requestContext(req),
    );
  }

  @ApiOkEnvelope(ClinicalResultResponseDto)
  @Get(':orderId/result')
  async getResult(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('orderId', ParseUUIDPipe) orderId: string,
  ) {
    return this.clinicalOrdersService.getResult(principal, orderId);
  }
}
