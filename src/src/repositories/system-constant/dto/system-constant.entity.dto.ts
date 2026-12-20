// libraries
import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class SystemConstantEntityDto {
  @ApiProperty({
    description: 'Unique key of the constant.',
    example: 'MAINTENANCE_MODE',
    type: String,
  })
  @IsNotEmpty()
  @IsString()
  key!: string;

  @ApiProperty({
    description: 'Value of the constant, when it needs one.',
    example: '300',
    type: String,
    required: false,
  })
  @IsOptional()
  @IsString()
  value?: string;

  @ApiProperty({
    description: 'Whether the constant is active.',
    example: true,
    type: Boolean,
  })
  @IsBoolean()
  status!: boolean;
}

export class SystemConstantGetDto extends PartialType(SystemConstantEntityDto) {}
