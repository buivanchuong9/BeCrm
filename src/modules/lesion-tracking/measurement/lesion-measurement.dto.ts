import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsUUID } from 'class-validator';
import { SEGMENTATION_METHODS } from '../reconstruction/lesion-reconstruction.dto';

// Multipart fields arrive as strings.
const toBoolean = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class PreviewMeasurementRequest {
  @IsUUID()
  sourceAssetId!: string;
}

export class CreateMeasurementRequest extends PreviewMeasurementRequest {
  @IsIn(SEGMENTATION_METHODS)
  segmentationMethod!: (typeof SEGMENTATION_METHODS)[number];

  @Transform(toBoolean)
  @IsBoolean()
  maskEdited!: boolean;

  /** The printed black square was checked to be 20 mm. Without it no mm are stored. */
  @Transform(toBoolean)
  @IsBoolean()
  cardSizeConfirmed!: boolean;
}

export class MeasurementSeriesQuery {
  @IsOptional()
  @IsUUID()
  baselineObservationId?: string;
}
