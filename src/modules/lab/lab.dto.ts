import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { LAB_FLAGS, LAB_LIST_STATUSES, LabFlag } from './lab-rules';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class ListLabTestsQuery {
  @ApiPropertyOptional({ enum: LAB_LIST_STATUSES })
  @IsOptional()
  @IsIn(LAB_LIST_STATUSES)
  status?: (typeof LAB_LIST_STATUSES)[number];

  @ApiPropertyOptional({ example: '2026-12-07', description: 'Bắt buộc với resulted và rejected' })
  @IsOptional()
  @Matches(DAY)
  date?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) search?: string;
}

export class LabSummaryQuery {
  @ApiPropertyOptional({ example: '2026-12-07' }) @IsOptional() @Matches(DAY) date?: string;
}

export class LabVersionRequest {
  @ApiProperty() @IsInt() @Min(1) version!: number;
}

export class RejectLabTestRequest extends LabVersionRequest {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}

export class LabResultRequest extends LabVersionRequest {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) value!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) unit?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) referenceRange?: string;
  @ApiPropertyOptional({ enum: LAB_FLAGS }) @IsOptional() @IsIn(LAB_FLAGS) flag?: LabFlag;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('all', { each: true })
  attachmentIds?: string[];
}

export class AmendLabResultRequest extends LabResultRequest {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) reason!: string;
}
