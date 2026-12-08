import { ClosedToPharmacy } from '../../core/security/closed-to-pharmacy.decorator';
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
  Sse,
  MessageEvent,
} from '@nestjs/common';
import { ApiOkResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { IsDateString, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { QueueTicketStatus } from '@prisma/client';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { ApiOkEnvelope, ApiOkListEnvelope } from '../../core/http/api-envelope.decorator';
import {
  QueueStationSummaryResponseDto,
  QueueTicketResponseDto,
  ReceptionSummaryResponseDto,
} from './dto/responses/queue-ticket-response.dto';
import { CallNextRequest } from './dto/call-next.dto';
import { CompleteTicketRequest, TicketActionRequest } from './dto/ticket-action.dto';
import { Public } from '../../core/security/public.decorator';
import { CreateWalkInTicketRequest } from './dto/create-walk-in.dto';
import { QueueTicketsService } from './queue-tickets.service';
import { from, interval, map, Observable, startWith, switchMap } from 'rxjs';
import { Portal } from '../../core/security/portal.decorator';
import { RequirePermission } from '../../common/authorization/require-permission.decorator';
import { PERMISSIONS } from '../../common/authorization/permissions.catalog';

const STATUS_VALUES = [
  'waiting',
  'called',
  'acknowledged',
  'in_service',
  'skipped',
  'completed',
  'routed',
  'cancelled',
  'no_show',
] as const;

class ListQueueTicketsQuery {
  @IsOptional() @IsUUID() clinicLocationId?: string;
  @IsOptional() @IsDateString() clinicDate?: string;
  @IsOptional() @IsString() department?: string;
  @IsOptional() @IsIn(STATUS_VALUES) status?: QueueTicketStatus;
  @IsOptional() @IsString() serviceStation?: string;
}

function requestContext(req: Request) {
  return { requestId: req.requestId, ip: req.ip, userAgent: req.header('user-agent') };
}

@ApiTags('queue')
@Portal('admin')
@ClosedToPharmacy()
@Controller({ path: 'queue-tickets', version: '1' })
export class QueueTicketsController {
  constructor(private readonly queueTicketsService: QueueTicketsService) {}

  @ApiOkListEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_VIEW)
  @Get()
  async list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: ListQueueTicketsQuery,
  ) {
    return this.queueTicketsService.list(principal, query);
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post('calls')
  @HttpCode(HttpStatus.OK)
  async callNext(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() dto: CallNextRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.callNext(principal, dto, requestContext(req));
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':ticketId/acknowledgements')
  @HttpCode(HttpStatus.OK)
  async acknowledge(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: TicketActionRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.acknowledge(principal, ticketId, dto, requestContext(req));
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':ticketId/service-starts')
  @HttpCode(HttpStatus.OK)
  async startService(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: TicketActionRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.startService(principal, ticketId, dto, requestContext(req));
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':ticketId/skips')
  @HttpCode(HttpStatus.OK)
  async skip(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: TicketActionRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.skip(principal, ticketId, dto, requestContext(req));
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':ticketId/return-to-queue')
  @HttpCode(HttpStatus.OK)
  async returnToQueue(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: TicketActionRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.returnToQueue(principal, ticketId, dto, requestContext(req));
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':ticketId/cancellations')
  @HttpCode(HttpStatus.OK)
  async cancel(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: TicketActionRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.cancel(principal, ticketId, dto, requestContext(req));
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':ticketId/no-shows')
  @HttpCode(HttpStatus.OK)
  async noShow(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: TicketActionRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.noShow(principal, ticketId, dto, requestContext(req));
  }

  @ApiOkEnvelope(QueueTicketResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':ticketId/completions')
  @HttpCode(HttpStatus.OK)
  async complete(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('ticketId', ParseUUIDPipe) ticketId: string,
    @Body() dto: CompleteTicketRequest,
    @Req() req: Request,
  ) {
    return this.queueTicketsService.complete(principal, ticketId, dto, requestContext(req));
  }

  @Public()
  @ApiOkEnvelope(QueueTicketResponseDto)
  @Post('walk-ins')
  @HttpCode(HttpStatus.CREATED)
  async createWalkIn(@Body() dto: CreateWalkInTicketRequest) {
    return this.queueTicketsService.createWalkIn(dto);
  }
}

@ApiTags('queue')
@Portal('admin')
@ClosedToPharmacy()
@Controller({ path: 'queue-stations', version: '1' })
export class QueueStationsController {
  constructor(private readonly queueTicketsService: QueueTicketsService) {}

  @ApiOkListEnvelope(QueueStationSummaryResponseDto)
  @RequirePermission(PERMISSIONS.QUEUE_VIEW)
  @Get()
  async list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query('clinicLocationId', ParseUUIDPipe) clinicLocationId: string,
  ) {
    return this.queueTicketsService.stations(principal, clinicLocationId);
  }
}

@ApiTags('reception')
@Portal('admin')
@ClosedToPharmacy()
@Controller({ path: 'reception', version: '1' })
export class ReceptionController {
  constructor(private readonly queueTicketsService: QueueTicketsService) {}

  @ApiOkEnvelope(ReceptionSummaryResponseDto)
  @Get('summary')
  async summary(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query('clinicLocationId', ParseUUIDPipe) clinicLocationId: string,
  ) {
    return this.queueTicketsService.receptionSummary(principal, clinicLocationId);
  }
}

@ApiTags('queue')
@Portal('admin')
@ClosedToPharmacy()
@Controller({ path: 'queue', version: '1' })
export class QueueContractController {
  constructor(private readonly service: QueueTicketsService) {}

  @RequirePermission(PERMISSIONS.QUEUE_VIEW)
  @Get()
  list(@CurrentUser() p: AuthenticatedPrincipal, @Query() q: ListQueueTicketsQuery) {
    return this.service.list(p, q);
  }

  @RequirePermission(PERMISSIONS.QUEUE_VIEW)
  @Sse('stream')
  @ApiProduces('text/event-stream')
  @ApiOkResponse({
    description: 'Queue snapshots as Server-Sent Events.',
    content: {
      'text/event-stream': {
        schema: { type: 'string', example: 'event: queue.snapshot\ndata: {...}\n\n' },
      },
    },
  })
  stream(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Query() q: ListQueueTicketsQuery,
  ): Observable<MessageEvent> {
    return interval(2_000).pipe(
      startWith(0),
      switchMap(() => from(this.service.list(p, q))),
      map((payload) => ({ type: 'queue.snapshot', data: payload })),
    );
  }

  @RequirePermission(PERMISSIONS.QUEUE_VIEW)
  @Get('stations')
  stations(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Query('clinicLocationId', ParseUUIDPipe) clinic: string,
  ) {
    return this.service.stations(p, clinic);
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post('call-next')
  call(@CurrentUser() p: AuthenticatedPrincipal, @Body() d: CallNextRequest, @Req() r: Request) {
    return this.service.callNext(p, d, requestContext(r));
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':id/acknowledge')
  acknowledge(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TicketActionRequest,
    @Req() r: Request,
  ) {
    return this.service.acknowledge(p, id, d, requestContext(r));
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':id/start-service')
  start(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TicketActionRequest,
    @Req() r: Request,
  ) {
    return this.service.startService(p, id, d, requestContext(r));
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':id/skip')
  skip(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TicketActionRequest,
    @Req() r: Request,
  ) {
    return this.service.skip(p, id, d, requestContext(r));
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':id/return-to-queue')
  returnToQueue(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TicketActionRequest,
    @Req() r: Request,
  ) {
    return this.service.returnToQueue(p, id, d, requestContext(r));
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':id/cancel')
  cancel(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TicketActionRequest,
    @Req() r: Request,
  ) {
    return this.service.cancel(p, id, d, requestContext(r));
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':id/no-show')
  noShow(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: TicketActionRequest,
    @Req() r: Request,
  ) {
    return this.service.noShow(p, id, d, requestContext(r));
  }

  @RequirePermission(PERMISSIONS.QUEUE_CALL)
  @Post(':id/complete')
  complete(
    @CurrentUser() p: AuthenticatedPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() d: CompleteTicketRequest,
    @Req() r: Request,
  ) {
    return this.service.complete(p, id, d, requestContext(r));
  }
}
