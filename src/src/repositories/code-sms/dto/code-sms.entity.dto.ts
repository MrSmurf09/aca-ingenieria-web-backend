// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsNotEmpty, IsNumber, IsString } from 'class-validator';

export class CodeSmsEntityDto {
  @ApiProperty({
    description: 'Unique code for the entity.',
    example: 'ABC123',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  code!: string;

  @ApiProperty({
    description: 'User ID associated with the code SMS.',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsNumber()
  userId!: number;

  @ApiProperty({
    description: 'Moment from which the code is no longer valid.',
    example: '2026-10-20T12:10:00.000Z',
    type: Date,
  })
  @IsNotEmpty()
  @IsDate()
  @Type(() => Date)
  expiresAt!: Date;
}

export class CodeSmsUpdateDto extends PartialType(CodeSmsEntityDto) {
  @ApiProperty({
    description: 'User ID (auto-incremental)',
    example: 1,
    type: Number,
  })
  @IsNotEmpty()
  @IsNumber()
  @Type(() => Number)
  id!: number;
}

export class CodeSmsGetDto extends PartialType(CodeSmsUpdateDto) {}
