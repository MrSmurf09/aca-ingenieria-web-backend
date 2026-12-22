// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { CommonAreaAdminService } from './common-area-admin.service';

// dto
import { CommonAreaBodyDto, CommonAreaResponseDto } from './dto/booking.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { COMMON_AREA_API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { Audit } from '../../common/decorators/audit.decorator';
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// constant
import * as ENDPOINTS from './constants/common-area.endpoints.json';
import * as AUDIT from './constants/common-area.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

@ApiTags(ENDPOINTS.CONTROLLER_PATH)
@Controller(ENDPOINTS.CONTROLLER_PATH)
export class CommonAreaController {
  constructor(private readonly areaService: CommonAreaAdminService) {}

  @Get(ENDPOINTS.LIST)
  @ApiSwaggerResponse(API_OPERATION.LIST, COMMON_AREA_API_ERRORS.LIST)
  @ApiOkResponse({ type: [CommonAreaResponseDto] })
  @RequirePermission(WORKSPACE_KEY.COMMON_AREAS, ACTION_KEY.VIEW)
  list() {
    return this.areaService.list();
  }

  @Post(ENDPOINTS.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, COMMON_AREA_API_ERRORS.CREATE)
  @ApiCreatedResponse()
  @Audit({ action: AUDIT.CREATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.COMMON_AREAS, ACTION_KEY.CREATE)
  create(@Body() body: CommonAreaBodyDto) {
    return this.areaService.create(body);
  }

  @Put(ENDPOINTS.UPDATE)
  @ApiSwaggerResponse(API_OPERATION.UPDATE, COMMON_AREA_API_ERRORS.UPDATE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.UPDATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.COMMON_AREAS, ACTION_KEY.EDIT)
  update(@Param('id', ParseIntPipe) id: number, @Body() body: CommonAreaBodyDto) {
    return this.areaService.update(id, body);
  }

  @Delete(ENDPOINTS.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, COMMON_AREA_API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.REMOVE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.COMMON_AREAS, ACTION_KEY.DELETE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.areaService.remove(id);
  }
}
