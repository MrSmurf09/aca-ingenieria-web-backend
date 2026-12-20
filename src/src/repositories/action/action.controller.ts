// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { ActionService } from './action.service';

// dto
import { ActionResponseDto, CreateActionDto, FindAllActionDto, UpdateActionBodyDto } from './dto/action.controller.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { RequirePermission } from '../../core/permissions-resolver/require-permission.decorator';

// constant
import * as CONSTANTS_ENDPOINTS_ACTION from './constants/action.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const CONTROLLER_PATH = CONSTANTS_ENDPOINTS_ACTION.CONTROLLER_PATH;

@ApiTags(CONTROLLER_PATH)
@Controller(CONTROLLER_PATH)
export class ActionController {
  constructor(private readonly actionService: ActionService) {}

  // Any authenticated user can read the action catalog (needed to render admin forms); only
  // mutating it requires PERMISSIONS_ADMINISTRATION.MANAGE below.
  @Get(CONSTANTS_ENDPOINTS_ACTION.GET_ALL)
  @ApiSwaggerResponse(API_OPERATION.GET_ALL, API_ERRORS.GET_ALL)
  @ApiOkResponse({ type: [ActionResponseDto] })
  @ApiBearerAuth('access-token')
  @UseGuards(AuthGuard('jwt'))
  findAll(@Query() findAllActionDto: FindAllActionDto): Promise<ActionResponseDto[]> {
    return this.actionService.findAll(findAllActionDto);
  }

  @Post(CONSTANTS_ENDPOINTS_ACTION.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, API_ERRORS.CREATE)
  @ApiCreatedResponse({ type: ActionResponseDto })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  create(@Body() createActionDto: CreateActionDto): Promise<ActionResponseDto> {
    return this.actionService.create(createActionDto);
  }

  @Put(CONSTANTS_ENDPOINTS_ACTION.UPDATE)
  @ApiSwaggerResponse(API_OPERATION.UPDATE, API_ERRORS.UPDATE)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  update(@Param('id', ParseIntPipe) id: number, @Body() updateActionDto: UpdateActionBodyDto): Promise<boolean> {
    return this.actionService.update({ ...updateActionDto, id });
  }

  @Delete(CONSTANTS_ENDPOINTS_ACTION.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @RequirePermission(WORKSPACE_KEY.PERMISSIONS_ADMINISTRATION, ACTION_KEY.MANAGE)
  remove(@Param('id', ParseIntPipe) id: number): Promise<boolean> {
    return this.actionService.remove(id);
  }
}
