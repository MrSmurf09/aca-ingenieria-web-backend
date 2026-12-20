// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';

export class RefreshTokenEntityDto {
  @ApiProperty({ description: 'Owner of the token.', example: 1, type: Number })
  @IsInt()
  @Min(1)
  userId!: number;

  @ApiProperty({ description: 'SHA-256 hash (hex) of the token.', example: 'a3f1...', type: String })
  @IsNotEmpty()
  @IsString()
  @Length(64, 64)
  tokenHash!: string;

  @ApiProperty({ description: 'Identifier shared by every rotation of one login.', type: String })
  @IsUUID()
  familyId!: string;

  @ApiProperty({ description: 'Absolute expiry of the token.', type: Date })
  @IsDate()
  @Type(() => Date)
  expiresAt!: Date;

  @ApiProperty({ description: 'Moment the token was revoked.', required: false, type: Date })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  revokedAt?: Date | null;

  @ApiProperty({ description: 'Id of the token that replaced this one.', required: false, type: Number })
  @IsOptional()
  @IsInt()
  replacedBy?: number | null;
}

export class RefreshTokenUpdateDto extends PartialType(RefreshTokenEntityDto) {
  @ApiProperty({ description: 'Token id (auto-incremental)', example: 1, type: Number })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class RefreshTokenGetDto extends PartialType(RefreshTokenUpdateDto) {}
