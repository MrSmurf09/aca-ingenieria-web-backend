// libraries
import { ApiProperty } from '@nestjs/swagger';

// How the first factor was proven: the session that follows the second factor keeps it (`amr`).
export type MfaFirstFactor = 'pwd' | 'otp';

// What the challenge remembers between the first and the second factor.
export interface MfaChallenge {
  userId: number;
  method: MfaFirstFactor;
}

export interface IssuedMfaChallenge {
  challengeToken: string;
  expiresInSeconds: number;
}

// Answer of `login` and `verification-code` when the account has two-step verification on: no session yet.
export class MfaRequiredResponse implements IssuedMfaChallenge {
  @ApiProperty({ description: 'Always true: the second factor is still missing.', example: true })
  mfaRequired!: true;

  @ApiProperty({
    description: 'Opaque, single-use token (not a JWT). Send it to POST /authentication/mfa with the code.',
    example: '<challenge-token>',
  })
  challengeToken!: string;

  @ApiProperty({ description: 'Seconds the challenge stays valid.', example: 300 })
  expiresInSeconds!: number;
}

export class MfaStatusResponse {
  @ApiProperty({ description: 'True when two-step verification is active for the account.', example: true })
  enabled!: boolean;

  @ApiProperty({ description: 'Recovery codes not used yet.', example: 10 })
  recoveryCodesRemaining!: number;
}

export class MfaSetupResponse {
  @ApiProperty({
    description: 'Base32 secret to type into an authenticator app. Shown only in this answer; a replay answers null.',
    example: '<base32-secret>',
    nullable: true,
    type: String,
  })
  secret!: string | null;

  @ApiProperty({
    description: 'otpauth:// URI for the QR code. Shown only in this answer; a replay answers null.',
    example: 'otpauth://totp/<issuer>:<account>?secret=<base32-secret>',
    nullable: true,
    type: String,
  })
  otpauthUri!: string | null;
}

export class MfaRecoveryCodesResponse {
  @ApiProperty({
    description: 'Ten single-use recovery codes. Shown only in this answer; a replay answers null.',
    example: ['XXXXX-XXXXX'],
    isArray: true,
    nullable: true,
    type: String,
  })
  recoveryCodes!: string[] | null;
}
