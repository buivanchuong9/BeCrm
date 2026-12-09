import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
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
import { FULFILLMENTS, ORDER_ACTIONS, OrderAction } from './pharmacy-rules';

/** With these bounds a full order still fits a 32-bit total check (see `orderTotal`). */
export const MAX_PRICE = 100_000_000;
export const MAX_QUANTITY = 999;
export const MAX_LINES = 50;

/** An emptied input arrives as ""; for an optional field that means "not given". */
const BlankAsAbsent = () =>
  Transform(({ value }) => (typeof value === 'string' && !value.trim() ? undefined : value));

export class OrderLineDto {
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(MAX_QUANTITY) quantity!: number;
}

export class SuggestionLineDto extends OrderLineDto {
  @ApiPropertyOptional()
  @BlankAsAbsent()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ProductRequest {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200) name!: string;
  @ApiProperty({ example: 'tuýp' }) @IsString() @IsNotEmpty() @MaxLength(30) unit!: string;
  @ApiProperty({ description: 'VND' }) @IsInt() @Min(0) @Max(MAX_PRICE) price!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(1_000_000) stock!: number;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(1000) uses!: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(1000) usage!: string;
  @ApiProperty() @IsBoolean() active!: boolean;
}

export class UpdateProductRequest extends ProductRequest {
  @ApiProperty() @IsInt() @Min(1) version!: number;
}

export class CounterRequest {
  @ApiProperty({ example: 'Tầng 1' }) @IsString() @IsNotEmpty() @MaxLength(50) floor!: string;
  @ApiProperty({ example: 'Quầy thuốc P.102' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  room!: string;

  @ApiPropertyOptional({ nullable: true })
  @BlankAsAbsent()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string | null;
}

export class SuggestionsRequest {
  @ApiProperty() @IsInt() @Min(1) version!: number;

  @ApiProperty({ type: [SuggestionLineDto] })
  @IsArray()
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => SuggestionLineDto)
  items!: SuggestionLineDto[];
}

export class SaleRequest {
  @ApiProperty() @IsInt() @Min(1) version!: number;

  @ApiProperty({ type: [OrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  items!: OrderLineDto[];
}

export class PharmacyScanRequest {
  @ApiProperty({ example: 'DHV1.…' }) @IsString() @IsNotEmpty() @MaxLength(200) code!: string;
}

export class CreateOrderRequest {
  @ApiProperty({ type: [OrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => OrderLineDto)
  items!: OrderLineDto[];

  @ApiProperty({ enum: FULFILLMENTS }) @IsIn(FULFILLMENTS) fulfillment!: 'pickup' | 'delivery';

  @ApiProperty({ example: '0901234567' })
  @IsString()
  @Matches(/^\+?\d[\d .-]{6,17}\d$/)
  phone!: string;

  @ApiPropertyOptional()
  @BlankAsAbsent()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  address?: string;

  @ApiPropertyOptional()
  @BlankAsAbsent()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

/** The store's own bounds: a shopping basket, not a clinic's stock-taking. */
export const STORE_MAX_LINES = 30;
export const STORE_MAX_QUANTITY = 99;

export class StoreOrderLineDto {
  @ApiProperty() @IsUUID() productId!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(STORE_MAX_QUANTITY) quantity!: number;
}

export class StoreOrderRequest extends OmitType(CreateOrderRequest, ['items'] as const) {
  @ApiProperty({ type: [StoreOrderLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(STORE_MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => StoreOrderLineDto)
  items!: StoreOrderLineDto[];
}

export class OrderActionRequest {
  @ApiProperty({ enum: ORDER_ACTIONS }) @IsIn(ORDER_ACTIONS) action!: OrderAction;
  @ApiProperty() @IsInt() @Min(1) version!: number;

  @ApiPropertyOptional()
  @BlankAsAbsent()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
