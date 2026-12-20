// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { PermissionService } from './permission.service';

// dto
import {
  CreatePermissionDto,
  FindAllPermissionDto,
  PermissionResponseDto,
  PermissionWithRelationsResponseDto,
} from './dto/permission.controller.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { RequirePermission } from '../../core/permissions-resolver/require-permission.decorator';

// constant
import * as CONSTANTS_ENDPOINTS_PERMISSION from './constants/permission.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_PERMISSION.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class PermissionController {
  constructor(private readonly permissionService: PermissionService) {}

  @Get(CONSTANTS_ENDPOINTS_PERMISSION.GET_ALL)
  @ApiSwaggerResponse(API_OPERATION.GET_ALL, API_ERRORS.GET_ALL)
  @ApiOkResponse({ type: [PermissionWithRelationsResponseDto] })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.VIEW)
  findAll(@Query() findAllPermissionDto: FindAllPermissionDto): Promise<PermissionWithRelationsResponseDto[]> {
    return this.permissionService.findAll(findAllPermissionDto);
  }

  @Post(CONSTANTS_ENDPOINTS_PERMISSION.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, API_ERRORS.CREATE)
  @ApiCreatedResponse({ type: PermissionResponseDto })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  create(@Body() createPermissionDto: CreatePermissionDto): Promise<PermissionResponseDto> {
    return this.permissionService.create(createPermissionDto);
  }

  @Delete(CONSTANTS_ENDPOINTS_PERMISSION.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  remove(@Param('id', ParseIntPipe) id: number): Promise<boolean> {
    return this.permissionService.remove(id);
  }
}
