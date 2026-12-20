// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Length, Min } from 'class-validator';

export class ActionEntityDto {
  @ApiProperty({
    description: 'Unique catalog key of the action (verb a permission can grant on a workspace).',
    example: 'VIEW',
    type: String,
    minLength: 2,
    maxLength: 40,
  })
  @IsNotEmpty()
  @IsString()
  @Length(2, 40)
  key!: string;

  @ApiProperty({
    description: 'Human-readable label of the action.',
    example: 'View',
    type: String,
    minLength: 2,
    maxLength: 80,
  })
  @IsNotEmpty()
  @IsString()
  @Length(2, 80)
  label!: string;

  @ApiProperty({
    description: 'Whether the action is active and selectable for new permissions.',
    example: true,
    type: Boolean,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ActionUpdateDto extends PartialType(ActionEntityDto) {
  @ApiProperty({
    description: 'ID of the action (auto-incremental).',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class ActionGetDto extends PartialType(ActionUpdateDto) {}
