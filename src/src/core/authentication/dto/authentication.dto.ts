// libraries
import { ApiProperty, PickType } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length } from 'class-validator';

// dto
import { UserEntityDto } from '../../../repositories/user/dto/user.entity.dto';
import { CodeSmsEntityDto } from '../../../repositories/code-sms/dto/code-sms.entity.dto';
import { CredentialAuthDto } from '../../../common/dto/global.dto';

export class ValidateEmailDto extends PickType(UserEntityDto, ['email'] as const) {}

export class VerificationCodeDto extends PickType(CodeSmsEntityDto, ['code'] as const) {}

export class ChangePasswordCredentialDto extends CredentialAuthDto {
  @ApiProperty({
    description: "Credential auth user ('password').",
    example: 'c2VjdXJlUGFzczEyMw==',
    type: String,
  })
  @IsNotEmpty({ message: 'credential-before-auth header is required' })
  @IsString({ message: 'credential-before-auth must be a string' })
  'credential-before-auth': string;
}

export class RefreshTokenDto {
  @ApiProperty({
    description: 'Refresh token received at login. It is single use: every call returns a new one.',
    example: '<refresh-token>',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  @Length(43, 128)
  refreshToken!: string;
}

export class MfaVerifyDto {
  @ApiProperty({
    description: 'The challenge token that login or verification-code answered. Single use, valid for 5 minutes.',
    example: '<challenge-token>',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  @Length(43, 128)
  challengeToken!: string;

  @ApiProperty({
    description: 'The 6-digit code of the authenticator app, or one of the recovery codes (XXXXX-XXXXX).',
    example: '123456',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  @Length(6, 20)
  code!: string;
}
