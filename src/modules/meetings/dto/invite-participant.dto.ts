import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class InviteParticipantDto {
  @ApiProperty({ format: 'uuid', description: 'A doctor or nurse from the candidates list' })
  @IsUUID()
  userId!: string;
}
