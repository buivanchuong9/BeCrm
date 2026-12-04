import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateGroupRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  organizationId!: string;

  @ApiProperty({ maxLength: 80 })
  @IsString()
  @MaxLength(80)
  name!: string;
}

export class InviteRequest {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  email!: string;
}

export class GroupMessageRequest {
  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  body!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  clientMessageId!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  mentionIds?: string[];

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  replyToId?: string;
}

export class GroupPinRequest {
  @ApiProperty()
  @IsBoolean()
  pinned!: boolean;
}

export class GroupMessagesQuery {
  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  afterSeq = 0;
}

export class GroupReadRequest {
  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  lastReadSeq!: number;
}

export class GroupRemoveRequest {
  @ApiPropertyOptional({ description: 'Chặn không cho mời lại' })
  @IsOptional()
  @IsBoolean()
  ban?: boolean;
}

export class GroupRoleRequest {
  @ApiProperty({ enum: ['owner', 'deputy', 'member'] })
  @IsIn(['owner', 'deputy', 'member'])
  role!: 'owner' | 'deputy' | 'member';
}
