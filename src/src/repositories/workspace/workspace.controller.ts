// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { WorkspaceService } from './workspace.service';

// dto
import {
  CreateWorkspaceDto,
  UpdateWorkspaceBodyDto,
  WorkspaceResponseDto,
  WorkspaceTreeDto,
} from './dto/workspace.controller.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { RequirePermission } from '../../core/permissions-resolver/require-permission.decorator';

// constant
import * as CONSTANTS_ENDPOINTS_WORKSPACE from './constants/workspace.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_WORKSPACE.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class WorkspaceController {
  constructor(private readonly workspaceService: WorkspaceService) {}

  // Any authenticated user needs this to render their own nav menu, not just admins.
  @Get(CONSTANTS_ENDPOINTS_WORKSPACE.GET_TREE)
  @ApiSwaggerResponse(API_OPERATION.GET_TREE, API_ERRORS.GET_TREE)
  @ApiOkResponse({ type: [WorkspaceTreeDto] })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  getTree(): Promise<WorkspaceTreeDto[]> {
    return this.workspaceService.getTree();
  }

  // Catalog administration: inactive workspaces included, so they can be reactivated.
  @Get(CONSTANTS_ENDPOINTS_WORKSPACE.GET_ALL)
  @ApiSwaggerResponse(API_OPERATION.GET_ALL, API_ERRORS.GET_ALL)
  @ApiOkResponse({ type: [WorkspaceResponseDto] })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.VIEW)
  findAll(): Promise<WorkspaceResponseDto[]> {
    return this.workspaceService.findAll();
  }

  @Post(CONSTANTS_ENDPOINTS_WORKSPACE.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, API_ERRORS.CREATE)
  @ApiCreatedResponse({ type: WorkspaceResponseDto })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  create(@Body() createWorkspaceDto: CreateWorkspaceDto): Promise<WorkspaceResponseDto> {
    return this.workspaceService.create(createWorkspaceDto);
  }

  @Put(CONSTANTS_ENDPOINTS_WORKSPACE.UPDATE)
  @ApiSwaggerResponse(API_OPERATION.UPDATE, API_ERRORS.UPDATE)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  update(@Param('id', ParseIntPipe) id: number, @Body() updateWorkspaceDto: UpdateWorkspaceBodyDto): Promise<boolean> {
    return this.workspaceService.update({ ...updateWorkspaceDto, id });
  }

  @Delete(CONSTANTS_ENDPOINTS_WORKSPACE.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  remove(@Param('id', ParseIntPipe) id: number): Promise<boolean> {
    return this.workspaceService.remove(id);
  }
}
