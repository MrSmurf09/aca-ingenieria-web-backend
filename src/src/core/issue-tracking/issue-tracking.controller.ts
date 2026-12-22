// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { IssueTrackingService } from './issue-tracking.service';

// dto
import {
  ChangeStatusDto,
  CommentBodyDto,
  IncidentBodyDto,
  IncidentDetailDto,
  IncidentResponseDto,
  ListIncidentsQueryDto,
} from './dto/issue-tracking.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';
import { ApiPaginatedResponse } from '../../infrastructure/documentation/decorators/api-paginated-response.decorator';

// decorators
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// strategies
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// constant
import * as ENDPOINTS from './constants/issue-tracking.endpoints.json';
import * as AUDIT from './constants/issue-tracking.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

@ApiTags(ENDPOINTS.CONTROLLER_PATH)
@Controller(ENDPOINTS.CONTROLLER_PATH)
export class IssueTrackingController {
  constructor(private readonly issueTrackingService: IssueTrackingService) {}

  @Get(ENDPOINTS.LIST)
  @ApiSwaggerResponse(API_OPERATION.LIST, API_ERRORS.LIST)
  @ApiPaginatedResponse(IncidentResponseDto)
  @RequirePermission(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListIncidentsQueryDto) {
    return this.issueTrackingService.list(user.id, query);
  }

  @Get(ENDPOINTS.FIND_ONE)
  @ApiSwaggerResponse(API_OPERATION.FIND_ONE, API_ERRORS.FIND_ONE)
  @ApiOkResponse({ type: IncidentDetailDto })
  @RequirePermission(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.VIEW)
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.issueTrackingService.findOne(user.id, id);
  }

  @Post(ENDPOINTS.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, API_ERRORS.CREATE)
  @ApiCreatedResponse()
  @Audit({ action: AUDIT.CREATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: IncidentBodyDto) {
    return this.issueTrackingService.create(user.id, body);
  }

  @Put(ENDPOINTS.UPDATE)
  @ApiSwaggerResponse(API_OPERATION.UPDATE, API_ERRORS.UPDATE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.UPDATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.EDIT)
  update(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number, @Body() body: IncidentBodyDto) {
    return this.issueTrackingService.update(user.id, id, body);
  }

  @Post(ENDPOINTS.CHANGE_STATUS)
  @ApiSwaggerResponse(API_OPERATION.CHANGE_STATUS, API_ERRORS.CHANGE_STATUS)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.CHANGE_STATUS, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.EDIT)
  changeStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ChangeStatusDto
  ) {
    return this.issueTrackingService.changeStatus(user.id, id, body);
  }

  @Post(ENDPOINTS.COMMENT)
  @ApiSwaggerResponse(API_OPERATION.COMMENT, API_ERRORS.COMMENT)
  @ApiCreatedResponse()
  @Audit({ action: AUDIT.COMMENT, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.VIEW)
  comment(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number, @Body() body: CommentBodyDto) {
    return this.issueTrackingService.comment(user.id, id, body);
  }

  @Delete(ENDPOINTS.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.REMOVE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.DELETE)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.issueTrackingService.remove(user.id, id);
  }
}
