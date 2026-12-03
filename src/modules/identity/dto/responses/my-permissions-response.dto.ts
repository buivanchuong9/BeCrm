import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

export class RolePermissionGrantDto {
  @ApiProperty({ enum: UserRole, example: UserRole.patient })
  role!: UserRole;

  @ApiProperty({ example: 'appointment.book' })
  permissionCode!: string;
}

export class MyPermissionsResponseDto {
  @ApiProperty({ type: [RolePermissionGrantDto] })
  permissions!: RolePermissionGrantDto[];
}
