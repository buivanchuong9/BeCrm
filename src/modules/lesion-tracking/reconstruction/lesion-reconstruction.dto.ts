import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNumber,
  IsOptional,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class SegmentationPointDto {
  @IsNumber()
  @Min(0)
  @Max(1)
  x!: number;

  @IsNumber()
  @Min(0)
  @Max(1)
  y!: number;

  /** 1 = lesion, 0 = not lesion. */
  @IsIn([0, 1])
  label!: number;
}

export class SegmentLesionRequest {
  @IsUUID()
  sourceAssetId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(32)
  @ValidateNested({ each: true })
  @Type(() => SegmentationPointDto)
  points?: SegmentationPointDto[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsNumber({}, { each: true })
  @Min(0, { each: true })
  @Max(1, { each: true })
  box?: number[];
}

export const SEGMENTATION_METHODS = [
  'redness-seed+sam2',
  'sam2-prompted',
  'grabcut-fallback',
  'manual',
] as const;

export class CreateReconstructionRequest {
  @IsUUID()
  sourceAssetId!: string;

  @IsIn(SEGMENTATION_METHODS)
  segmentationMethod!: (typeof SEGMENTATION_METHODS)[number];

  // Multipart fields arrive as strings.
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  maskEdited!: boolean;
}

const Vector3 = () => (target: object, key: string) => {
  IsArray()(target, key);
  ArrayMinSize(3)(target, key);
  ArrayMaxSize(3)(target, key);
  IsNumber({ allowNaN: false, allowInfinity: false }, { each: true })(target, key);
  Min(-1000, { each: true })(target, key);
  Max(1000, { each: true })(target, key);
};

export class SaveViewStateRequest {
  @Vector3()
  position!: number[];

  @Vector3()
  target!: number[];

  @Vector3()
  up!: number[];

  @IsNumber()
  @Min(0.01)
  @Max(100)
  zoom!: number;

  @IsNumber()
  @Min(0)
  @Max(2)
  reliefWeight!: number;

  @IsBoolean()
  showMask!: boolean;

  @IsBoolean()
  wireframe!: boolean;
}

export class ReconstructionComparisonQuery {
  @IsUUID()
  previousId!: string;

  @IsUUID()
  currentId!: string;
}
