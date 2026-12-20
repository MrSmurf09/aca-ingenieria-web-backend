// libraries
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsNotEmpty, Min } from 'class-validator';

// Internal pivot row, never exposed through its own controller — written only by RoleService's
// assignPermissions() full-replace. Kept as a dedicated DTO instead of reusing the entity so `create()`
// doesn't require id/createdAt/updatedAt.
export class RolePermissionEntityDto {
  @ApiProperty({ example: 1, type: Number })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  roleId!: number;

  @ApiProperty({ example: 1, type: Number })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  permissionId!: number;
}
