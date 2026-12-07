import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SelfSkin3dSegmentRequest {
  /** Multipart text field holding a JSON array of clicks. */
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  points?: string;

  /** JSON [x0,y0,x1,y1] of a rectangle dragged around the lesion. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  box?: string;
}
