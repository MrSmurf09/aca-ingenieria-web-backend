// libraries
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length } from 'class-validator';

export class ActivateAccountDto {
  @ApiProperty({
    description: 'The token of the activation link the welcome email carries. Single use, valid for 48 hours.',
    example: '<activation-token>',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  @Length(43, 128)
  token!: string;
}

export class ActivatedAccountResponseDto {
  @ApiProperty({
    description: 'Email of the activated account, so the page can sign the person in with the password just chosen.',
    example: 'ana@example.com',
    type: String,
  })
  email!: string;
}
