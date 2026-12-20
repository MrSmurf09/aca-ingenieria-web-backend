// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class UserMfaEntityDto {
  @ApiProperty({ description: 'Account that owns the second factor.', example: 1, type: Number })
  @IsInt()
  @Min(1)
  userId!: number;

  @ApiProperty({ description: 'Encrypted TOTP secret (`v1:iv:tag:data`).', type: String })
  @IsNotEmpty()
  @IsString()
  secretEncrypted!: string;

  @ApiProperty({ description: 'Moment the setup was confirmed; empty while it is in progress.', required: false })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  confirmedAt?: Date | null;

  @ApiProperty({ description: 'Step of the last accepted code.', required: false, type: String })
  @IsOptional()
  @IsString()
  lastUsedStep?: string | null;
}

export class UserMfaUpdateDto extends PartialType(UserMfaEntityDto) {
  @ApiProperty({ description: 'Row id (auto-incremental)', example: 1, type: Number })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class UserMfaGetDto extends PartialType(UserMfaUpdateDto) {}
