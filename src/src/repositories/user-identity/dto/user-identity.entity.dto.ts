// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsNotEmpty, IsOptional, IsString, Length, Min } from 'class-validator';

export class UserIdentityEntityDto {
  @ApiProperty({ description: 'Account that owns the identity.', example: 1, type: Number })
  @IsInt()
  @Min(1)
  userId!: number;

  @ApiProperty({ description: 'Sign-in provider key.', example: 'password', maxLength: 32, type: String })
  @IsNotEmpty()
  @IsString()
  @Length(1, 32)
  provider!: string;

  @ApiProperty({ description: "The account's id at the provider.", example: '1', maxLength: 255, type: String })
  @IsNotEmpty()
  @IsString()
  @Length(1, 255)
  providerUserId!: string;

  @ApiProperty({ description: 'Last sign-in through this identity.', required: false, type: Date })
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  lastLoginAt?: Date | null;
}

export class UserIdentityUpdateDto extends PartialType(UserIdentityEntityDto) {
  @ApiProperty({ description: 'Identity id (auto-incremental)', example: 1, type: Number })
  @IsInt()
  @Min(1)
  @Type(() => Number)
  id!: number;
}

export class UserIdentityGetDto extends PartialType(UserIdentityUpdateDto) {}
