// libraries
import { Body, Controller, Get, Param, ParseIntPipe, Put } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { PermissionsAdministrationService } from './permissions-administration.service';

// dto
import { AssignUserPermissionsDto } from './dto/permissions-administration.dto';

// interface
import { UserPermissionsDto, WorkspaceAdminTreeDto } from './permissions-administration.interface';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';
import { Audit } from '../../common/decorators/audit.decorator';

// constant
import * as CONSTANTS_ENDPOINTS_PERMISSIONS_ADMIN from './constants/permissions-administration.endpoints.json';
import * as CONSTANTS_AUDIT_PERMISSIONS_ADMIN from './constants/permissions-administration.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_PERMISSIONS_ADMIN.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class PermissionsAdministrationController {
  constructor(private readonly permissionsAdministrationService: PermissionsAdministrationService) {}

  @Get(CONSTANTS_ENDPOINTS_PERMISSIONS_ADMIN.WORKSPACE_TREE)
  @ApiSwaggerResponse(API_OPERATION.WORKSPACE_TREE, API_ERRORS.WORKSPACE_TREE)
  @ApiOkResponse({ type: [WorkspaceAdminTreeDto] })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.VIEW)
  getWorkspaceTree(): Promise<WorkspaceAdminTreeDto[]> {
    return this.permissionsAdministrationService.getWorkspaceTree();
  }

  @Get(CONSTANTS_ENDPOINTS_PERMISSIONS_ADMIN.GET_USER_PERMISSIONS)
  @ApiSwaggerResponse(API_OPERATION.GET_USER_PERMISSIONS, API_ERRORS.GET_USER_PERMISSIONS)
  @ApiOkResponse({ type: UserPermissionsDto })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.VIEW)
  getUserPermissions(@Param('userId', ParseIntPipe) userId: number): Promise<UserPermissionsDto> {
    return this.permissionsAdministrationService.getUserPermissions(userId);
  }

  @Put(CONSTANTS_ENDPOINTS_PERMISSIONS_ADMIN.ASSIGN_USER_PERMISSIONS)
  @ApiSwaggerResponse(API_OPERATION.ASSIGN_USER_PERMISSIONS, API_ERRORS.ASSIGN_USER_PERMISSIONS)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  @Audit({
    action: CONSTANTS_AUDIT_PERMISSIONS_ADMIN.ASSIGN_USER_PERMISSIONS,
    module: CONSTANTS_AUDIT_PERMISSIONS_ADMIN.MODULE,
  })
  assignUserPermissions(
    @Param('userId', ParseIntPipe) userId: number,
    @Body() assignUserPermissionsDto: AssignUserPermissionsDto
  ): Promise<boolean> {
    return this.permissionsAdministrationService.assignUserPermissions(userId, assignUserPermissionsDto);
  }
}
