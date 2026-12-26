// libraries
import { ApiProperty } from '@nestjs/swagger';

// dto
import { UserResponseDto } from '../../repositories/user/dto/user.controller.dto';

export class ValidateEmailResponse {
  @ApiProperty({
    description:
      'Opaque ticket to send as the credential-identifier header of verification-code. The answer is the same whether or not the email belongs to an account.',
    example: 'k3X9m2Qw0pLr7ZcT5vYb1HnJ8aDfGe4UiOs6RtMyEKA',
  })
  credential!: string;
}

export class LoginResponse {
  @ApiProperty({ description: 'User data without sensitive information', type: UserResponseDto })
  user!: UserResponseDto;

  @ApiProperty({
    description: 'Access token (HS256, 15 minutes at most)',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  token!: string;

  @ApiProperty({
    description: 'Single-use refresh token to get a new access token',
    example: '<refresh-token>',
  })
  refreshToken!: string;

  @ApiProperty({
    description: 'True while the password is a temporary one: every route but the password-change ones answers 403.',
    example: false,
  })
  mustChangePassword!: boolean;
}

export class ValidateSessionResponse {
  @ApiProperty({
    description: 'Always true: reaching the handler means the JWT guard accepted the access token.',
    example: true,
  })
  status!: boolean;
}

export class RefreshResponse {
  @ApiProperty({ description: 'New access token', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  token!: string;

  @ApiProperty({
    description: 'New refresh token; the previous one is no longer valid',
    example: '<refresh-token>',
  })
  refreshToken!: string;
}
