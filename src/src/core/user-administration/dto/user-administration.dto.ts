// libraries
import { ApiProperty, PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

// dto
import { UserEntityDto } from '../../../repositories/user/dto/user.entity.dto';

export class CreateUserDto extends PickType(UserEntityDto, ['name', 'nickName', 'email'] as const) {
  @ApiProperty({ description: 'Role the account is born with.', example: 2, type: Number, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  roleId!: number;
}

export class CreatedUserResponseDto {
  @ApiProperty({
    description:
      'Id of the new user. The account starts pending: the welcome email carries the link where the person chooses their password.',
    example: 12,
    type: Number,
  })
  id!: number;
}

export class TemporaryPasswordResponseDto {
  @ApiProperty({
    description:
      'Temporary password, shown only in this answer. The person must replace it at the first login. A replay of the same Idempotency-Key answers null: it is never stored.',
    example: 'Kp7#mWq2Xv9@Rt4n',
    type: String,
    nullable: true,
  })
  temporaryPassword!: string | null;
}
