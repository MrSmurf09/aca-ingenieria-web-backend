// libraries
import { Body, Controller, Delete, Header, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

// services
import { UserAdministrationService } from './user-administration.service';

// dto
import { CreatedUserResponseDto, CreateUserDto, TemporaryPasswordResponseDto } from './dto/user-administration.dto';

// decorator
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// constant
import * as CONSTANTS_ENDPOINTS_USER_ADMINISTRATION from './constants/user-administration.endpoints.json';
import * as CONSTANTS_AUDIT_USER_ADMINISTRATION from './constants/user-administration.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';
import { THROTTLE } from '../../common/constants/global/throttle.constants';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_USER_ADMINISTRATION.CONTROLLER_PATH;

// Same `user` path as the repository controller: the routes that combine the user with roles, sessions and the
// permission cache live here, the plain reads and self-service ones in repositories/user.
@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class UserAdministrationController {
  constructor(private readonly userAdministrationService: UserAdministrationService) {}

  // Admin-only: no public self-signup (see the user-roles-permissions spec, Flow 6/D5). The answer carries only the id:
  // the person chooses their password with the link of the welcome email.
  @Post(CONSTANTS_ENDPOINTS_USER_ADMINISTRATION.CREATE_USER)
  @Idempotent()
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({
    action: CONSTANTS_AUDIT_USER_ADMINISTRATION.CREATE_USER,
    module: CONSTANTS_AUDIT_USER_ADMINISTRATION.MODULE,
  })
  @ApiSwaggerResponse(API_OPERATION.CREATE_USER, API_ERRORS.CREATE_USER)
  @ApiCreatedResponse({ type: CreatedUserResponseDto })
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.CREATE)
  createUser(
    @Body() createUserDto: CreateUserDto,
    @CurrentUser() actor: AuthenticatedUser
  ): Promise<CreatedUserResponseDto> {
    return this.userAdministrationService.createUser(createUserDto, actor.id);
  }

  @Post(CONSTANTS_ENDPOINTS_USER_ADMINISTRATION.RESEND_ACTIVATION)
  @Idempotent()
  @Throttle(THROTTLE.SENSITIVE)
  @Audit({
    action: CONSTANTS_AUDIT_USER_ADMINISTRATION.RESEND_ACTIVATION,
    module: CONSTANTS_AUDIT_USER_ADMINISTRATION.MODULE,
  })
  @ApiSwaggerResponse(API_OPERATION.RESEND_ACTIVATION, API_ERRORS.RESEND_ACTIVATION)
  @ApiCreatedResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.CREATE)
  resendActivation(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthenticatedUser): Promise<boolean> {
    return this.userAdministrationService.resendActivation(id, actor.id);
  }

  // The answer carries the temporary password once: it is never cached (`no-store`) and the idempotency store keeps it
  // redacted.
  @Post(CONSTANTS_ENDPOINTS_USER_ADMINISTRATION.TEMPORARY_PASSWORD)
  @Idempotent({ redact: ['temporaryPassword'] })
  @Throttle(THROTTLE.SENSITIVE)
  @Header('Cache-Control', 'no-store')
  @Audit({
    action: CONSTANTS_AUDIT_USER_ADMINISTRATION.TEMPORARY_PASSWORD,
    module: CONSTANTS_AUDIT_USER_ADMINISTRATION.MODULE,
  })
  @ApiSwaggerResponse(API_OPERATION.TEMPORARY_PASSWORD, API_ERRORS.TEMPORARY_PASSWORD)
  @ApiCreatedResponse({ type: TemporaryPasswordResponseDto })
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.CREATE)
  generateTemporaryPassword(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthenticatedUser
  ): Promise<TemporaryPasswordResponseDto> {
    return this.userAdministrationService.generateTemporaryPassword(id, actor.id);
  }

  @Delete(CONSTANTS_ENDPOINTS_USER_ADMINISTRATION.REMOVE)
  @Audit({
    action: CONSTANTS_AUDIT_USER_ADMINISTRATION.REMOVE_USER,
    module: CONSTANTS_AUDIT_USER_ADMINISTRATION.MODULE,
  })
  @ApiSwaggerResponse(API_OPERATION.REMOVE_USER, API_ERRORS.REMOVE_USER)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.USERS_ADMINISTRATION, ACTION_KEY.DELETE)
  removeUser(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthenticatedUser): Promise<boolean> {
    return this.userAdministrationService.deleteUser(id, actor.id);
  }
}
