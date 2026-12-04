import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ChatConversationStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CursorPaginationQuery } from '../../../core/pagination/pagination.dto';

export const MAX_MESSAGE_LENGTH = 4000;
export const MAX_IMAGES_PER_MESSAGE = 5;

export class StartConversationRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  organizationId!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Lịch khám của hội thoại. Bỏ trống: hội thoại chung.',
  })
  @IsOptional()
  @IsUUID()
  appointmentId?: string;
}

export class SendMessageRequest {
  @ApiPropertyOptional({
    maxLength: MAX_MESSAGE_LENGTH,
    description: 'Văn bản thuần, không phải HTML.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_MESSAGE_LENGTH)
  body?: string;

  @ApiProperty({ format: 'uuid', description: 'Do client sinh; dùng lại khi gửi lại đúng tin đó.' })
  @IsUUID()
  clientMessageId!: string;

  @ApiPropertyOptional({ type: [String], maxItems: MAX_IMAGES_PER_MESSAGE })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_IMAGES_PER_MESSAGE)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  attachmentIds?: string[];

  @ApiPropertyOptional({ format: 'uuid', description: 'Tin đang được trả lời, cùng hội thoại.' })
  @IsOptional()
  @IsUUID()
  replyToId?: string;
}

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export class ReactRequest {
  @ApiPropertyOptional({ enum: REACTION_EMOJIS, nullable: true, description: 'null: bỏ cảm xúc.' })
  @IsOptional()
  @IsIn(REACTION_EMOJIS)
  emoji?: string | null;
}

export class ListMessagesQuery {
  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  afterSeq = 0;

  @ApiPropertyOptional({
    description:
      'Lấy các tin mới nhất có seq nhỏ hơn số này (cuộn lên xem tin cũ). Khi có, bỏ qua afterSeq; hasMore nghĩa là còn tin cũ hơn.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  beforeSeq?: number;

  @ApiPropertyOptional({
    description: 'Chỉ trả cảm xúc của tin có seq từ số này (tin cũ nhất client đang giữ).',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  reactionsFromSeq?: number;

  @ApiPropertyOptional({
    description: 'Chỉ lấy tin mới và trạng thái; bỏ cảm xúc, ghim, đã xem, trực tuyến.',
  })
  @IsOptional()
  @IsIn(['true'])
  delta?: string;

  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
}

export class MarkReadRequest {
  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  lastReadSeq!: number;
}

export class ListInboxQuery extends CursorPaginationQuery {
  @ApiPropertyOptional({ enum: ChatConversationStatus })
  @IsOptional()
  @IsEnum(ChatConversationStatus)
  status?: ChatConversationStatus;

  @ApiPropertyOptional()
  @IsOptional()
  // Query strings arrive as text; implicit conversion would turn "false" into true.
  @Transform(({ obj }) =>
    obj.unread === 'true' ? true : obj.unread === 'false' ? false : obj.unread,
  )
  @IsBoolean()
  unread?: boolean;
}

export class TransferConversationRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  staffUserId!: string;
}

export class PinRequest {
  @ApiProperty()
  @IsBoolean()
  pinned!: boolean;
}
