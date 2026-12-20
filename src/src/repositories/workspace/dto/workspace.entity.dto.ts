// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Length, Min } from 'class-validator';

export class WorkspaceEntityDto {
  @ApiProperty({
    description: 'Unique catalog key of the workspace (menu/resource node).',
    example: 'HOME',
    type: String,
    minLength: 2,
    maxLength: 80,
  })
  @IsNotEmpty()
  @IsString()
  @Length(2, 80)
  key!: string;

  @ApiProperty({
    description: 'Human-readable label shown in the menu.',
    example: 'Inicio',
    type: String,
    minLength: 1,
    maxLength: 120,
  })
  @IsNotEmpty()
  @IsString()
  @Length(1, 120)
  label!: string;

  @ApiProperty({
    description: 'Frontend route of this workspace. Empty string for a group-only node with no page of its own.',
    example: '/home',
    type: String,
    required: false,
    maxLength: 160,
  })
  @IsOptional()
  @IsString()
  @Length(0, 160)
  route?: string;

  @ApiProperty({
    description: 'Icon identifier shown in the menu.',
    example: 'icon_reports',
    type: String,
    required: false,
    maxLength: 80,
  })
  @IsOptional()
  @IsString()
  @Length(0, 80)
  icon?: string;

  @ApiProperty({
    description: 'Menu group this workspace belongs to.',
    example: 0,
    type: Number,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  group!: number;

  @ApiProperty({
    description: 'Display order within its group/parent.',
    example: 0,
    type: Number,
    required: false,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Type(() => Number)
  sortOrder?: number;

  @ApiProperty({
    description: 'ID of the parent workspace, if this is a child node in the menu tree.',
    example: null,
    type: Number,
    required: false,
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  parentId?: number;

  @ApiProperty({
    description: 'Whether the workspace is active and selectable for new permissions.',
    example: true,
    type: Boolean,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class WorkspaceUpdateDto extends PartialType(WorkspaceEntityDto) {
  @ApiProperty({
    description: 'ID of the workspace (auto-incremental).',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class WorkspaceGetDto extends PartialType(WorkspaceUpdateDto) {}
