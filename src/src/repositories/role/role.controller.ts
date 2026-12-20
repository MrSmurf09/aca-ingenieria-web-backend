// libraries
import { Body, Controller, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { RoleService } from './role.service';

// dto
import { AssignRolePermissionsDto, CreateRoleDto, RoleResponseDto, UpdateRoleBodyDto } from './dto/role.controller.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { RequirePermission } from '../../core/permissions-resolver/require-permission.decorator';

// constant
import * as CONSTANTS_ENDPOINTS_ROLE from './constants/role.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_ROLE.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Get(CONSTANTS_ENDPOINTS_ROLE.GET_ALL)
  @ApiSwaggerResponse(API_OPERATION.GET_ALL, API_ERRORS.GET_ALL)
  @ApiOkResponse({ type: [RoleResponseDto] })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.VIEW)
  findAll(): Promise<RoleResponseDto[]> {
    return this.roleService.findAll();
  }

  @Post(CONSTANTS_ENDPOINTS_ROLE.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, API_ERRORS.CREATE)
  @ApiCreatedResponse({ type: RoleResponseDto })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  create(@Body() createRoleDto: CreateRoleDto) {
    return this.roleService.create(createRoleDto);
  }

  @Put(CONSTANTS_ENDPOINTS_ROLE.UPDATE)
  @ApiSwaggerResponse(API_OPERATION.UPDATE, API_ERRORS.UPDATE)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  update(@Param('id', ParseIntPipe) id: number, @Body() updateRoleDto: UpdateRoleBodyDto): Promise<boolean> {
    return this.roleService.update({ ...updateRoleDto, id });
  }

  @Put(CONSTANTS_ENDPOINTS_ROLE.ASSIGN_PERMISSIONS)
  @ApiSwaggerResponse(API_OPERATION.ASSIGN_PERMISSIONS, API_ERRORS.ASSIGN_PERMISSIONS)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  assignPermissions(
    @Param('id', ParseIntPipe) id: number,
    @Body() assignRolePermissionsDto: AssignRolePermissionsDto
  ): Promise<boolean> {
    return this.roleService.assignPermissions(id, assignRolePermissionsDto.permissionIds);
  }
}
