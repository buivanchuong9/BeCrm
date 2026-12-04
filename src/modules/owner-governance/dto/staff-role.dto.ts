import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

/** Platform and medical administration are deliberately absent. */
export const PROMOTABLE_ROLES = [
  'doctor',
  'nurse',
  'receptionist',
  'pharmacist',
  'lab_technician',
  'imaging_technician',
  'care_coordinator',
  'customer_care_employee',
] as const;
export type PromotableRole = (typeof PROMOTABLE_ROLES)[number];

class ApprovedRoleChange {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ enum: PROMOTABLE_ROLES })
  @IsIn(PROMOTABLE_ROLES)
  role!: PromotableRole;

  @ApiProperty({ minLength: 10, maxLength: 500 })
  @IsString()
  @MinLength(10)
  @MaxLength(500)
  reason!: string;

  @ApiProperty({ description: 'Mã 6 số trong ứng dụng xác thực của người duyệt' })
  @Matches(/^\d{6}$/)
  mfaCode!: string;
}

export class GrantStaffRoleRequest extends ApprovedRoleChange {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  clinicLocationId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Bắt buộc với bác sĩ' })
  @IsOptional()
  @IsUUID()
  departmentId?: string;

  @ApiPropertyOptional({ description: 'Số chứng chỉ hành nghề, bắt buộc với bác sĩ' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  licenseNumber?: string;
}

export class RevokeStaffRoleRequest extends ApprovedRoleChange {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  organizationId!: string;
}
