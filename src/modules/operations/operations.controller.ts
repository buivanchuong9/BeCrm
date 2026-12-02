import {
  Body,
  Controller,
  Get,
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
import { Request, Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ApiBody, ApiConsumes, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { RequireIdempotencyKey } from '../../core/idempotency/idempotency-key.decorator';
import { Public } from '../../core/security/public.decorator';
import { UploadIdempotencyInterceptor } from './upload-idempotency.interceptor';
import { OperationsService } from './operations.service';
import { Portal } from '../../core/security/portal.decorator';
import { ClinicalWrite } from '../../core/security/clinical-write.decorator';

const context = (req: Request) => ({
  requestId: req.requestId,
  ip: req.ip,
  userAgent: req.header('user-agent'),
});

class AlertRequest {
  @IsIn([
    'new_red_flag_symptom',
    'worsening_symptoms',
    'treatment_failure',
    'urgent_contact_request',
    'abnormal_home_monitoring',
    'medication_side_effect',
    'missed_follow_up',
    'no_response',
    'medication_non_adherence',
  ])
  trigger!:
    | 'new_red_flag_symptom'
    | 'worsening_symptoms'
    | 'treatment_failure'
    | 'urgent_contact_request'
    | 'abnormal_home_monitoring'
    | 'medication_side_effect'
    | 'missed_follow_up'
    | 'no_response'
    | 'medication_non_adherence';
  @IsString() note!: string;
}
class EncounterRequestDto {
  @IsString() reason!: string;
  @IsString() requestedByRole!: string;
  @IsOptional() @IsUUID() sourceAlertId?: string;
}
class DecisionRequest {
  @IsIn(['approve', 'reject']) decision!: 'approve' | 'reject';
  @IsOptional() @IsString() department?: string;
}
class ClientEventRequest {
  @ApiProperty({ example: 'CLIENT_RENDER_ERROR' })
  @IsString()
  action!: string;

  @ApiPropertyOptional({ example: 'Application' })
  @IsOptional()
  @IsString()
  entityType?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  entityId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  encounterId?: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, nullable: true })
  @IsOptional()
  @IsObject()
  previousState?: Record<string, unknown> | null;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true, nullable: true })
  @IsOptional()
  @IsObject()
  newState?: Record<string, unknown> | null;

  @ApiProperty({ example: 'Cannot convert object to primitive value' })
  @IsString()
  reason!: string;

  @ApiPropertyOptional({ example: 'ErrorBoundary' })
  @IsOptional()
  @IsString()
  sourceModule?: string;

  @ApiProperty({ enum: ['info', 'warning', 'critical'], example: 'critical' })
  @IsIn(['info', 'warning', 'critical'])
  severity!: 'info' | 'warning' | 'critical';

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsDateString()
  occurredAt?: string;
}
class PresignRequest {
  @IsString() fileName!: string;
  @IsString() contentType!: string;
  @IsIn(['clinical-document', 'progress-photo', 'avatar', 'intake-image', 'lesion-image'])
  context!: string;
}
class ConfirmUploadRequest {
  @IsString() fileHash!: string;
}
class DirectUploadRequest {
  @IsIn(['clinical-document', 'progress-photo', 'avatar', 'intake-image', 'lesion-image'])
  context!: string;
}
class SupportRequest {
  @IsString() topic!: string;
  @IsString() @MaxLength(4000) message!: string;
}
class MedicationScheduleDto {
  @IsString() timezone!: string;
  @IsDateString() startDate!: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsArray()
  @ArrayMinSize(1)
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { each: true })
  times!: string[];
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  daysOfWeek?: number[];
}
class ReminderRequest {
  @IsOptional() @IsUUID() prescriptionId?: string;
  @IsString() medicationName!: string;
  @ValidateNested()
  @Type(() => MedicationScheduleDto)
  schedule!: MedicationScheduleDto;
}
class PhotoRequest {
  @IsUUID() fileId!: string;
  @IsDateString() takenAt!: string;
  @IsOptional() @IsString() note?: string;
}
class DeletionRequest {
  @IsOptional() @IsString() reason?: string;
}
class RefillRequest {
  @IsOptional() @IsString() reason?: string;
}

@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ path: 'patients', version: '1' })
export class PatientOperationsController {
  constructor(private readonly service: OperationsService) {}
  @RequireIdempotencyKey({ clinical: true })
  @Post(':patientId/alerts')
  createAlert(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
    @Body() d: AlertRequest,
    @Req() r: Request,
  ) {
    return this.service.createAlert(p, id, d.trigger, d.note, context(r));
  }
  @Get(':patientId/alerts') alerts(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.patientAlerts(p, id);
  }
  @RequireIdempotencyKey() @Post(':patientId/encounter-requests') encounterRequest(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
    @Body() d: EncounterRequestDto,
    @Req() r: Request,
  ) {
    return this.service.requestEncounter(p, id, d, context(r));
  }
  @Get(':patientId/medication-reminders') reminders(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.reminders(p, id);
  }
  @Post(':patientId/medication-reminders') addReminder(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
    @Body() d: ReminderRequest,
    @Req() r: Request,
  ) {
    return this.service.addReminder(p, id, d, context(r));
  }
  @Post(':patientId/progress-photos') progressPhoto(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
    @Body() d: PhotoRequest,
    @Req() r: Request,
  ) {
    return this.service.addProgressPhoto(p, id, d, context(r));
  }
  @Get(':patientId/health-summary') healthSummary(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.healthSummary(p, id);
  }
  @Get(':patientId/health-score-history') healthHistory(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.healthHistory(p, id);
  }
  @Get(':patientId/reports/overview') overview(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.report(p, id, 'overview');
  }
  @Get(':patientId/reports/treatment-history') treatment(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.report(p, id, 'treatment-history');
  }
  @Get(':patientId/reports/medicine-history') medicine(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.report(p, id, 'medicine-history');
  }
  @Get(':patientId/reports/ai-summary') ai(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
  ) {
    return this.service.report(p, id, 'ai-summary');
  }
  @Get(':patientId/reports/export') async export(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) id: string,
    @Query('format') format: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (format === 'pdf') {
      const file = await this.service.exportReportPdf(p, id);
      res.type('application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="dermahealth-${id}.pdf"`);
      return file;
    }
    return this.service.exportReport(p, id);
  }
}

@ClinicalWrite()
@Portal('admin')
@Controller({ path: 'alerts', version: '1' })
export class AlertsController {
  constructor(private readonly service: OperationsService) {}
  @Get() list(@CurrentUser() p: AuthenticatedPrincipal, @Query('status') status?: string) {
    return this.service.alerts(p, status);
  }
  @Post(':alertId/close') close(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('alertId', ParseUUIDPipe) id: string,
    @Req() r: Request,
  ) {
    return this.service.closeAlert(p, id, context(r));
  }
}

@ClinicalWrite()
@Portal('admin')
@Controller({ path: 'encounter-requests', version: '1' })
export class EncounterRequestsController {
  constructor(private readonly service: OperationsService) {}
  @Get() list(@CurrentUser() p: AuthenticatedPrincipal, @Query('status') status?: string) {
    return this.service.encounterRequests(p, status);
  }
  @RequireIdempotencyKey({ clinical: true })
  @Post(':requestId/decide')
  decide(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('requestId', ParseUUIDPipe) id: string,
    @Body() d: DecisionRequest,
    @Req() r: Request,
  ) {
    return this.service.decideEncounterRequest(p, id, d.decision, d.department, context(r));
  }
}

@Portal('admin')
@Controller({ path: 'audit', version: '1' })
export class AuditController {
  constructor(private readonly service: OperationsService) {}
  @Get() list(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Query()
    q: {
      entityType?: string;
      patientId?: string;
      encounterId?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      pageSize?: number;
    },
  ) {
    return this.service.auditEvents(p, q);
  }
  @Get('encounters/:id') encounter(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.auditEvents(p, { encounterId: id });
  }
  @Get('patients/:id') patient(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.auditEvents(p, { patientId: id });
  }
  @Post('client-events') client(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Body() d: ClientEventRequest,
    @Req() r: Request,
  ) {
    return this.service.clientEvent(p, d, context(r));
  }
}

@Portal('admin')
@Controller({ path: 'integrations', version: '1' })
export class IntegrationsController {
  constructor(private readonly service: OperationsService) {}
  @Get('connections') connections(@CurrentUser() p: AuthenticatedPrincipal) {
    return this.service.connections(p);
  }
  @Get('connections/:id/messages') messages(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.messages(p, id);
  }
  @Post('connections/:id/retry') retry(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: Request,
  ) {
    return this.service.retryConnection(p, id, context(r));
  }
  @Post('connections/:id/reconcile') reconcile(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: Request,
  ) {
    return this.service.reconcileConnection(p, id, context(r));
  }
}

@Portal('admin')
@Controller({ path: 'dashboard', version: '1' })
export class DashboardController {
  constructor(private readonly service: OperationsService) {}
  @Get('operational-kpis') kpis(@CurrentUser() p: AuthenticatedPrincipal) {
    return this.service.operationalKpis(p);
  }
}

@Portal('user', 'admin')
@Controller({ path: 'uploads', version: '1' })
export class UploadsController {
  constructor(private readonly service: OperationsService) {}

  @RequireIdempotencyKey({ clinical: true, multipart: true })
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'context'],
      properties: {
        file: { type: 'string', format: 'binary' },
        context: {
          type: 'string',
          enum: ['clinical-document', 'progress-photo', 'avatar', 'intake-image', 'lesion-image'],
        },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024 } }),
    // Order matters: the upload must be parsed before its content can be hashed.
    UploadIdempotencyInterceptor,
  )
  upload(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Body() d: DirectUploadRequest,
    @UploadedFile()
    file: {
      originalname: string;
      mimetype: string;
      size: number;
      buffer: Buffer;
    },
    @Req() r: Request,
  ) {
    return this.service.directUpload(p, d.context, file, context(r));
  }

  @Post('presign') presign(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Body() d: PresignRequest,
    @Req() r: Request,
  ) {
    return this.service.presign(p, d, context(r));
  }
  @Post(':fileId/confirm') confirm(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('fileId', ParseUUIDPipe) id: string,
    @Body() d: ConfirmUploadRequest,
    @Req() r: Request,
  ) {
    return this.service.confirmUpload(p, id, d.fileHash, context(r));
  }

  @Public()
  @Get(':fileId/content')
  async content(
    @Param('fileId', ParseUUIDPipe) id: string,
    @Query('expires') expiresRaw: string,
    @Query('signature') signature: string,
    @Res() response: Response,
  ) {
    const file = await this.service.openLocalUpload(id, Number(expiresRaw), signature ?? '');
    response.status(HttpStatus.OK);
    response.setHeader('Content-Type', file.contentType);
    response.setHeader('Content-Length', String(file.contentLength));
    response.setHeader('Cache-Control', 'private, max-age=3600');
    // helmet's default Cross-Origin-Resource-Policy is "same-origin", which
    // blocks the frontend (a different origin from this API) from rendering
    // this signed, access-controlled URL in an <img> tag. The signature
    // query param is already the access control for this route, so it's
    // safe to relax CORP specifically here.
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    response.end(Buffer.from(file.bytes));
  }
}

@Portal('user', 'admin')
@Controller({ path: 'support', version: '1' })
export class SupportController {
  constructor(private readonly service: OperationsService) {}
  @Post('tickets') create(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Body() d: SupportRequest,
    @Req() r: Request,
  ) {
    return this.service.supportTicket(p, d.topic, d.message, context(r));
  }
}

@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ path: 'medication-reminders', version: '1' })
export class MedicationRemindersController {
  constructor(private readonly service: OperationsService) {}
  @Patch(':id/taken') taken(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() r: Request,
  ) {
    return this.service.reminderTaken(p, id, context(r));
  }
}

@ClinicalWrite()
@Portal('user', 'admin')
@Controller({ path: 'prescriptions', version: '1' })
export class PrescriptionOperationsController {
  constructor(private readonly service: OperationsService) {}
  @Post(':id/refill-request') refill(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: RefillRequest,
    @Req() r: Request,
  ) {
    return this.service.requestRefill(p, id, d.reason, context(r));
  }
}

@Portal('user', 'admin')
@Controller({ path: 'users', version: '1' })
export class UserOperationsController {
  constructor(private readonly service: OperationsService) {}
  @Post(':id/deletion-request') deletion(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: DeletionRequest,
    @Req() r: Request,
  ) {
    return this.service.deletionRequest(p, id, d.reason, context(r));
  }
}
