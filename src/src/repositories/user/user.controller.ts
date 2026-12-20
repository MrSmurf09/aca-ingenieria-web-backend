// libraries
import { Body, Controller, Get, Param, ParseIntPipe, Put, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { UserService } from './user.service';

// dto
import {
  AdminUpdateUserDto,
  ListUsersQueryDto,
  MyProfileDto,
  UpdateUserDto,
  UserListItemDto,
} from './dto/user.controller.dto';
import { UserEntity } from './entities/user.entity';
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';
import { PaginatedResponseDto } from '../../common/dto/pagination.dto';

// decorator
import { AllowPendingPasswordChange } from '../../common/decorators/allow-pending-password-change.decorator';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../core/permissions-resolver/require-permission.decorator';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';
import { ApiPaginatedResponse } from '../../infrastructure/documentation/decorators/api-paginated-response.decorator';

// constant
import * as CONSTANTS_ENDPOINTS_USER from './constants/user.endpoints.json';
import * as CONSTANTS_AUDIT_USER from './constants/user.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_USER.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class UserController {
  constructor(private readonly userService: UserService) {}

  // Self-service: always the caller's own account, taken from the JWT, open to any authenticated user.
  // Basic data only: a password change goes through authentication/change-password (checks the current
  // password, applies the lockout and closes every session) — never through this route.
  @Put(CONSTANTS_ENDPOINTS_USER.UPDATE_USER)
  @Audit({ action: CONSTANTS_AUDIT_USER.UPDATE_USER, module: CONSTANTS_AUDIT_USER.MODULE })
  @ApiSwaggerResponse(API_OPERATION.UPDATE_USER, API_ERRORS.UPDATE_USER)
  @ApiOkResponse({ type: Boolean })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  updateUser(@Req() { user }: { user: UserEntity }, @Body() updateUserDto: UpdateUserDto) {
    return this.userService.updateUser(user.id, updateUserDto);
  }

  // Self-service read of the caller's own profile: no permission needed, the account comes from the token.
  @Get(CONSTANTS_ENDPOINTS_USER.ME)
  @AllowPendingPasswordChange()
  @ApiSwaggerResponse(API_OPERATION.ME, API_ERRORS.ME)
  @ApiOkResponse({ type: MyProfileDto })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  me(@CurrentUser() user: AuthenticatedUser): Promise<MyProfileDto> {
    return this.userService.getMyProfile(user.id);
  }

  @Get(CONSTANTS_ENDPOINTS_USER.LIST_USERS)
  @ApiSwaggerResponse(API_OPERATION.LIST_USERS, API_ERRORS.LIST_USERS)
  @ApiPaginatedResponse(UserListItemDto)
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.VIEW)
  listUsers(@Query() query: ListUsersQueryDto): Promise<PaginatedResponseDto<UserListItemDto>> {
    return this.userService.listUsers(query);
  }

  @Get(CONSTANTS_ENDPOINTS_USER.FIND_ONE)
  @ApiSwaggerResponse(API_OPERATION.FIND_ONE, API_ERRORS.FIND_ONE)
  @ApiOkResponse({ type: UserListItemDto })
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.VIEW)
  findOne(@Param('id', ParseIntPipe) id: number): Promise<UserListItemDto> {
    return this.userService.findOneForAdmin(id);
  }

  @Put(CONSTANTS_ENDPOINTS_USER.ADMIN_UPDATE)
  @Audit({ action: CONSTANTS_AUDIT_USER.ADMIN_UPDATE, module: CONSTANTS_AUDIT_USER.MODULE })
  @ApiSwaggerResponse(API_OPERATION.ADMIN_UPDATE, API_ERRORS.ADMIN_UPDATE)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.EDIT)
  adminUpdate(@Param('id', ParseIntPipe) id: number, @Body() adminUpdateUserDto: AdminUpdateUserDto): Promise<boolean> {
    return this.userService.adminUpdate(id, adminUpdateUserDto);
  }
}
