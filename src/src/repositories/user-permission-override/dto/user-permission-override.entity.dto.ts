// libraries
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, Min } from 'class-validator';

// entities
import { UserPermissionOverrideEffect } from '../entities/user-permission-override.entity';

const EFFECTS: UserPermissionOverrideEffect[] = ['grant', 'revoke'];

// Internal pivot row, never exposed through its own controller — written only by
// core/permissions-administration's PUT (Flow 5) full-replace of a user's overrides.
export class UserPermissionOverrideEntityDto {
  @ApiProperty({ example: 1, type: Number })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  userId!: number;

  @ApiProperty({ example: 1, type: Number })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  permissionId!: number;

  @ApiProperty({ example: 'grant', enum: EFFECTS })
  @IsIn(EFFECTS)
  effect!: UserPermissionOverrideEffect;
}
