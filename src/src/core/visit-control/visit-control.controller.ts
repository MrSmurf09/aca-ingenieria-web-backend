// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { VisitControlService } from './visit-control.service';

// dto
import { ListVisitsQueryDto, VisitBodyDto, VisitResponseDto } from './dto/visit-control.dto';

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
import * as ENDPOINTS from './constants/visit-control.endpoints.json';
import * as AUDIT from './constants/visit-control.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

@ApiTags(ENDPOINTS.CONTROLLER_PATH)
@Controller(ENDPOINTS.CONTROLLER_PATH)
export class VisitControlController {
  constructor(private readonly visitControlService: VisitControlService) {}

  @Get(ENDPOINTS.LIST)
  @ApiSwaggerResponse(API_OPERATION.LIST, API_ERRORS.LIST)
  @ApiPaginatedResponse(VisitResponseDto)
  @RequirePermission(WORKSPACE_KEY.VISITS, ACTION_KEY.VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListVisitsQueryDto) {
    return this.visitControlService.list(user.id, query);
  }

  @Post(ENDPOINTS.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, API_ERRORS.CREATE)
  @ApiCreatedResponse()
  @Audit({ action: AUDIT.CREATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.VISITS, ACTION_KEY.CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: VisitBodyDto) {
    return this.visitControlService.create(user.id, body);
  }

  @Put(ENDPOINTS.UPDATE)
  @ApiSwaggerResponse(API_OPERATION.UPDATE, API_ERRORS.UPDATE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.UPDATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.VISITS, ACTION_KEY.EDIT)
  update(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number, @Body() body: VisitBodyDto) {
    return this.visitControlService.update(user.id, id, body);
  }

  @Post(ENDPOINTS.CANCEL)
  @ApiSwaggerResponse(API_OPERATION.CANCEL, API_ERRORS.CANCEL)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.CANCEL, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.VISITS, ACTION_KEY.EDIT)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.visitControlService.cancel(user.id, id);
  }

  @Post(ENDPOINTS.CHECK_IN)
  @ApiSwaggerResponse(API_OPERATION.CHECK_IN, API_ERRORS.CHECK_IN)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.CHECK_IN, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.VISITS, ACTION_KEY.EDIT)
  checkIn(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.visitControlService.checkIn(user.id, id);
  }

  @Post(ENDPOINTS.CHECK_OUT)
  @ApiSwaggerResponse(API_OPERATION.CHECK_OUT, API_ERRORS.CHECK_OUT)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.CHECK_OUT, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.VISITS, ACTION_KEY.EDIT)
  checkOut(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.visitControlService.checkOut(user.id, id);
  }

  @Delete(ENDPOINTS.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.REMOVE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.VISITS, ACTION_KEY.DELETE)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.visitControlService.remove(user.id, id);
  }
}
