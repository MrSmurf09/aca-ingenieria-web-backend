// libraries
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length } from 'class-validator';

export class MfaCodeDto {
  @ApiProperty({
    description: 'The 6-digit code of the authenticator app (or, where allowed, a recovery code).',
    example: '123456',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  @Length(6, 20)
  code!: string;
}
