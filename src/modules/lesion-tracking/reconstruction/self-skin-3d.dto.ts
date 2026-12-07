import { IsOptional, IsString, MaxLength } from 'class-validator';

export class SelfSkin3dSegmentRequest {
  /** Multipart text field holding a JSON array of clicks. */
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  points?: string;
}
