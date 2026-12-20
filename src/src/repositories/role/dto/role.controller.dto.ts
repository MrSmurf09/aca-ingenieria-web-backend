// libraries
import { ApiProperty, OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsInt, Min } from 'class-validator';

// dto
import { RoleEntityDto, RoleUpdateDto } from './role.entity.dto';

export class CreateRoleDto extends OmitType(RoleEntityDto, [] as const) {}

// key is set once at creation and never changes afterwards, per the spec's "catalog key" semantics.
export class UpdateRoleDto extends OmitType(RoleUpdateDto, ['key'] as const) {}

// Body of PUT /role/update/:id: the id comes from the route. A class (not `Omit<>`) so the ValidationPipe
// validates it and rejects a `key`.
export class UpdateRoleBodyDto extends OmitType(UpdateRoleDto, ['id'] as const) {}

export class RoleResponseDto extends RoleEntityDto {
  @ApiProperty({
    description: 'ID of the role (auto-incremental).',
    example: 1,
    type: Number,
  })
  id!: number;

  @ApiProperty({
    description: 'IDs of the permissions currently assigned to this role.',
    example: [1, 2, 3],
    type: [Number],
  })
  permissionIds!: number[];
}

export class AssignRolePermissionsDto {
  @ApiProperty({
    description: 'Full set of permission IDs this role should have (replaces the existing set).',
    example: [1, 2, 3],
    type: [Number],
  })
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Type(() => Number)
  permissionIds!: number[];
}
