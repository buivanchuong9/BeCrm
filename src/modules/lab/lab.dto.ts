import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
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
  ValidateNested,
} from 'class-validator';
import { LAB_ORDER_ACTIONS, LabOrderAction } from './lab-rules';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export class ListLabOrdersQuery {
  @ApiPropertyOptional({
    example: '2026-12-07',
    description: 'Ngày của các phiếu đã trả kết quả; mặc định hôm nay.',
  })
  @IsOptional()
  @Matches(DAY)
  date?: string;
}

export class LabOrderScanRequest {
  @ApiProperty({ description: 'Nội dung QR của phiếu khám.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  code!: string;
}

export class LabResultItem {
  @ApiProperty() @IsUUID() testId!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) result!: string;
}

export class LabOrderActionRequest {
  @ApiProperty({ enum: LAB_ORDER_ACTIONS }) @IsIn(LAB_ORDER_ACTIONS) action!: LabOrderAction;
  @ApiProperty() @IsInt() @Min(1) version!: number;

  @ApiPropertyOptional({ type: [LabResultItem], description: 'Bắt buộc với return_results.' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LabResultItem)
  results?: LabResultItem[];
}
