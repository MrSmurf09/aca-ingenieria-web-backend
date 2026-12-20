// libraries
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, Min, ValidateNested } from 'class-validator';

// entities
import { UserPermissionOverrideEffect } from '../../../repositories/user-permission-override/entities/user-permission-override.entity';

const EFFECTS: UserPermissionOverrideEffect[] = ['grant', 'revoke'];

export class OverrideItemDto {
  @ApiProperty({ description: 'ID of the permission this override applies to.', example: 1, type: Number })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  permissionId!: number;

  @ApiProperty({
    description: 'Whether this override grants or revokes the permission.',
    example: 'grant',
    enum: EFFECTS,
  })
  @IsIn(EFFECTS)
  effect!: UserPermissionOverrideEffect;
}

export class AssignUserPermissionsDto {
  @ApiProperty({ description: 'ID of the role to assign to the user.', example: 1, type: Number })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  roleId!: number;

  @ApiProperty({
    description: "Full set of per-permission overrides on top of the role (replaces the user's existing overrides).",
    type: [OverrideItemDto],
  })
  @ValidateNested({ each: true })
  @Type(() => OverrideItemDto)
  overrides!: OverrideItemDto[];
}
