import { Controller, Get, Param, ParseUUIDPipe, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CurrentUser } from '../../core/security/current-user.decorator';
import { AuthenticatedPrincipal } from '../../core/security/auth.types';
import { RequirePermission } from '../../common/authorization/require-permission.decorator';
import { PERMISSIONS } from '../../common/authorization/permissions.catalog';
import { DoctorsService } from './doctors.service';
import { Portal } from '../../core/security/portal.decorator';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

class DashboardQuery {
  @IsOptional() @Matches(ISO_DATE) date?: string;
  @IsOptional() @IsUUID() clinicLocationId?: string;
}

class MyPatientsQuery {
  @IsOptional() @IsString() @MaxLength(100) search?: string;
  @IsOptional() @IsIn(['mine', 'organization']) scope: 'mine' | 'organization' = 'mine';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 20;
  @IsOptional() @IsIn(['lastEncounterAt:desc', 'name:asc']) sort:
    | 'lastEncounterAt:desc'
    | 'name:asc' = 'lastEncounterAt:desc';
}

class MyAppointmentsQuery {
  @IsOptional() @Matches(ISO_DATE) date?: string;
  @IsOptional() @Matches(ISO_DATE) from?: string;
  @IsOptional() @Matches(ISO_DATE) to?: string;
  @IsOptional() @IsIn(['pending', 'rejected', 'upcoming', 'done', 'cancelled', 'missed']) status?:
    | 'pending'
    | 'rejected'
    | 'upcoming'
    | 'done'
    | 'cancelled'
    | 'missed';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 50;
}

function requestContext(req: Request) {
  return { requestId: req.requestId, ip: req.ip, userAgent: req.header('user-agent') };
}

@ApiTags('doctors')
@Portal('admin')
@Controller({ path: 'doctors/me', version: '1' })
export class DoctorsController {
  constructor(private readonly doctors: DoctorsService) {}

  // Express's default weak ETag + If-None-Match → 304 covers the light
  // refresh the UI does every 15–30s.
  @ApiOperation({ summary: 'Tổng quan bác sĩ (dashboard)' })
  @RequirePermission(PERMISSIONS.MODULE_DASHBOARD_VIEW)
  @Get('dashboard')
  async dashboard(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: DashboardQuery,
  ) {
    return { data: await this.doctors.getDashboard(principal, query) };
  }

  @ApiOperation({ summary: 'Danh sách bệnh nhân của tôi' })
  @Get('patients')
  async patients(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: MyPatientsQuery,
    @Req() req: Request,
  ) {
    return { data: await this.doctors.listMyPatients(principal, query, requestContext(req)) };
  }

  @ApiOperation({ summary: 'Lịch hẹn của bác sĩ' })
  @Get('appointments')
  async appointments(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: MyAppointmentsQuery,
  ) {
    return { data: await this.doctors.listMyAppointments(principal, query) };
  }
}

@ApiTags('doctors')
@Portal('admin')
@Controller({ path: 'patients', version: '1' })
export class PatientClinicalSummaryController {
  constructor(private readonly doctors: DoctorsService) {}

  @ApiOperation({ summary: 'Tóm tắt lâm sàng trước khi khám' })
  @RequirePermission(PERMISSIONS.PATIENT_READ_ASSIGNED)
  @Get(':patientId/clinical-summary')
  async clinicalSummary(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Req() req: Request,
  ) {
    return { data: await this.doctors.getClinicalSummary(principal, patientId, requestContext(req)) };
  }
}
