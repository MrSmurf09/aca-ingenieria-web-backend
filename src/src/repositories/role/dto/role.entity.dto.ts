// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, Length, Min } from 'class-validator';

export class RoleEntityDto {
  @ApiProperty({
    description: 'Unique catalog key of the role.',
    example: 'admin',
    type: String,
    minLength: 2,
    maxLength: 40,
  })
  @IsNotEmpty()
  @IsString()
  @Length(2, 40)
  key!: string;

  @ApiProperty({
    description: 'Human-readable label of the role.',
    example: 'Administrator',
    type: String,
    minLength: 2,
    maxLength: 80,
  })
  @IsNotEmpty()
  @IsString()
  @Length(2, 80)
  label!: string;

  @ApiProperty({
    description: 'Whether the role is active and assignable to a user.',
    example: true,
    type: Boolean,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class RoleUpdateDto extends PartialType(RoleEntityDto) {
  @ApiProperty({
    description: 'ID of the role (auto-incremental).',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class RoleGetDto extends PartialType(RoleUpdateDto) {}
