// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class MfaRecoveryCodeEntityDto {
  @ApiProperty({ description: 'Account that owns the code.', example: 1, type: Number })
  @IsInt()
  @Min(1)
  userId!: number;

  @ApiProperty({ description: 'Argon2 hash of the code.', type: String })
  @IsNotEmpty()
  @IsString()
  codeHash!: string;

  @ApiProperty({ description: 'Keyed lookup value (hex HMAC) of the code.', type: String })
  @IsNotEmpty()
  @IsString()
  lookupHash!: string;

  @ApiProperty({ description: 'Moment the code was used.', required: false })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  usedAt?: Date | null;
}

export class MfaRecoveryCodeUpdateDto extends PartialType(MfaRecoveryCodeEntityDto) {
  @ApiProperty({ description: 'Row id (auto-incremental)', example: 1, type: Number })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class MfaRecoveryCodeGetDto extends PartialType(MfaRecoveryCodeUpdateDto) {}
