import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiOkListEnvelope } from '../../core/http/api-envelope.decorator';
import { OrganizationsService } from './organizations.service';
import { DepartmentResponseDto } from './dto/organization-response.dto';
import { Portal } from '../../core/security/portal.decorator';

class ListDepartmentsQuery {
  @IsOptional() @IsUUID() clinicLocationId?: string;
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsIn(['active', 'inactive']) status?: 'active' | 'inactive';
}

/** Top-level reference-data resource per docs/api.md section 25:
 * `GET /api/v1/departments`. */
@ApiTags('departments')
@Portal('user', 'admin')
@Controller({ path: 'departments', version: '1' })
export class DepartmentsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @ApiOkListEnvelope(DepartmentResponseDto)
  @Get()
  async list(@Query() query: ListDepartmentsQuery) {
    return { data: await this.organizationsService.listDepartments(query) };
  }
}
