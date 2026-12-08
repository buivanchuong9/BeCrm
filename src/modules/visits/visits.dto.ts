import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { MAX_LINES, SuggestionLineDto } from '../pharmacy/pharmacy.dto';
import { VISIT_STATUSES, VisitStatus } from './visit-flow';

export const VISIT_ACTIONS = [
  'cancel',
  'check_in',
  'mark_no_show',
  'call',
  'save_preliminary',
  'request_tests',
  'collect_sample',
  'reject_sample',
  'record_results',
  'submit_conclusion',
  'return_to_exam',
  'sign_electronic',
  'confirm_paper_signature',
  'add_addendum',
] as const;
export type VisitAction = (typeof VISIT_ACTIONS)[number];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const SHIFTS = ['morning', 'afternoon', 'evening'] as const;

export class TestResultDto {
  @ApiProperty() @IsUUID() testId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(4000) result!: string;
}

export class MedicationDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) name!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) dose!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(100) frequency!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(365) durationDays!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) instructions?: string;
}

export class VisitActionRequest {
  @ApiProperty({ enum: VISIT_ACTIONS }) @IsIn(VISIT_ACTIONS) action!: VisitAction;
  @ApiProperty() @IsInt() @Min(1) version!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(8000) note?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  tests?: string[];

  @ApiPropertyOptional({ type: [TestResultDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => TestResultDto)
  results?: TestResultDto[];

  @ApiPropertyOptional() @IsOptional() @IsUUID() testId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) diagnosis?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4000) advice?: string;

  @ApiPropertyOptional({ type: [MedicationDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => MedicationDto)
  medications?: MedicationDto[];

  @ApiPropertyOptional({
    type: [SuggestionLineDto],
    description: 'Với submit_conclusion: thay danh sách sản phẩm gợi ý; bỏ trống thì giữ nguyên.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => SuggestionLineDto)
  suggestedProducts?: SuggestionLineDto[];
}

export class VisitScanRequest {
  @ApiProperty({ example: 'DHV1.…' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  code!: string;
}

export class ListVisitsQuery {
  @ApiProperty({ example: '2026-12-04' }) @Matches(DAY) date!: string;

  @ApiPropertyOptional({ enum: VISIT_STATUSES })
  @IsOptional()
  @IsIn(VISIT_STATUSES)
  status?: VisitStatus;
}

export class VisitAttachmentRequest {
  @ApiProperty({ enum: ['photo', 'signed_scan'] })
  @IsIn(['photo', 'signed_scan'])
  kind!: 'photo' | 'signed_scan';
}

export class CreateRoomRequest {
  @ApiProperty() @IsUUID() clinicLocationId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(80) name!: string;
}

export class UpdateRoomRequest {
  @ApiPropertyOptional() @IsOptional() @IsString() @IsNotEmpty() @MaxLength(80) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}

export class ListShiftsQuery {
  @ApiProperty({ example: '2026-12-04' }) @Matches(DAY) date!: string;
}

export class CreateShiftRequest {
  @ApiProperty() @IsUUID() roomId!: string;
  @ApiProperty() @IsUUID() practitionerId!: string;
  @ApiProperty({ example: '2026-12-04' }) @Matches(DAY) date!: string;
  @ApiProperty({ enum: SHIFTS }) @IsIn(SHIFTS) shift!: (typeof SHIFTS)[number];
}
