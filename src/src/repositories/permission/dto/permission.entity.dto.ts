// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, Min } from 'class-validator';

export class PermissionEntityDto {
  @ApiProperty({
    description: 'ID of the workspace this permission grants an action on.',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  workspaceId!: number;

  @ApiProperty({
    description: 'ID of the action this permission grants.',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  actionId!: number;

  @ApiProperty({
    description: 'Whether the permission is active and assignable to a role or user override.',
    example: true,
    type: Boolean,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PermissionUpdateDto extends PartialType(PermissionEntityDto) {
  @ApiProperty({
    description: 'ID of the permission (auto-incremental).',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class PermissionGetDto extends PartialType(PermissionUpdateDto) {}
