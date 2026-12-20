// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsString, IsEmail, Length, IsNumber } from 'class-validator';

export class UserEntityDto {
  @ApiProperty({
    description: 'Users full name.',
    example: 'User Test',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  name!: string;

  @ApiProperty({
    description: 'Users nickname. Must be between 3 and 255 characters.',
    example: 'User123',
    type: String,
    minLength: 3,
    maxLength: 255,
  })
  @IsNotEmpty()
  @IsString()
  @Length(3, 255)
  nickName!: string;

  @ApiProperty({
    description: 'Users e-mail address. Must be a valid address.',
    example: 'user_test@example.com',
    type: String,
    format: 'email',
  })
  @IsNotEmpty()
  @IsEmail()
  email!: string;

  @ApiProperty({
    description: 'Users password. Must be between 6 and 255 characters.',
    example: 'my_password123',
    type: String,
    minLength: 6,
    maxLength: 255,
  })
  @IsNotEmpty()
  @IsString()
  @Length(6, 255)
  password!: string;
}

export class UserUpdateDto extends PartialType(UserEntityDto) {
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

export class UserGetDto extends PartialType(UserUpdateDto) {}
