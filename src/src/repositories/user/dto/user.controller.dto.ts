// libraries
import { ApiProperty, OmitType, PartialType, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

// dto
import { UserEntityDto } from './user.entity.dto';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto';

// constants
import {
  USER_LIST_SEARCH_MAX_LENGTH,
  USER_LIST_SORT_FIELDS,
  UserListSortField,
} from '../constants/user-list.constants';

export class UpdateUserDto extends PartialType(OmitType(UserEntityDto, ['password'] as const)) {}

export class UserResponseDto extends PickType(UserEntityDto, ['name', 'nickName', 'email'] as const) {
  @ApiProperty({
    description: 'User ID (auto-incremental)',
    example: 1,
    type: Number,
  })
  id!: number;
}

// Admin-only basic-info edit (role/permission assignment is a separate endpoint, see
// core/permissions-administration) — never includes password, that stays on the self-service
// change-password/recover-password flows only.
export class AdminUpdateUserDto extends PartialType(OmitType(UserEntityDto, ['password'] as const)) {
  @ApiProperty({
    description: 'Whether the user account is active.',
    example: true,
    type: Boolean,
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  isState?: boolean;
}

export class UserListItemDto extends UserResponseDto {
  @ApiProperty({ description: 'Whether the user account is active.', example: true, type: Boolean })
  isState!: boolean;

  @ApiProperty({
    description: 'Catalog key of the role assigned to the user, if any.',
    example: 'admin',
    type: String,
    nullable: true,
  })
  roleKey!: string | null;

  @ApiProperty({
    description: 'ID of the profile photo (read it with GET /user-avatar/:userId), or null when there is none.',
    example: 12,
    type: Number,
    nullable: true,
  })
  avatarFileId!: number | null;

  @ApiProperty({
    description: 'Whether the account is still waiting for its first password (never activated).',
    example: false,
    type: Boolean,
  })
  pendingActivation!: boolean;
}

// The caller's own profile (GET /user/me): the same sanitized shape as the admin list, plus the role's
// display label for the profile header. Never carries password or lockout fields.
export class MyProfileDto extends UserListItemDto {
  @ApiProperty({
    description: 'Display label of the role assigned to the user, if any.',
    example: 'Administrador',
    type: String,
    nullable: true,
  })
  roleLabel!: string | null;
}

// GET /user/list-users: paging plus a text search over name, nickname and email and a role filter.
export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiProperty({
    description: 'Case-insensitive text contained in the name, nickname or email.',
    example: 'perez',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MaxLength(USER_LIST_SEARCH_MAX_LENGTH)
  search?: string;

  @ApiProperty({
    description: 'Role keys to keep (repeat the parameter for several: ?roleKeys=admin&roleKeys=member).',
    example: ['admin'],
    required: false,
    type: [String],
  })
  @IsOptional()
  // A single ?roleKeys=admin arrives as a string; several arrive as an array.
  @Transform(({ value }: { value: unknown }) => (Array.isArray(value) ? (value as unknown[]) : [value]))
  @IsArray()
  @IsString({ each: true })
  roleKeys?: string[];

  @ApiProperty({ description: 'Column to sort by.', enum: USER_LIST_SORT_FIELDS, required: false, default: 'name' })
  @IsOptional()
  @IsIn(USER_LIST_SORT_FIELDS)
  sortBy: UserListSortField = 'name';
}
