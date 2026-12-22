// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { ResidencyService } from './residency.service';

// dto
import {
  ApartmentBodyDto,
  ApartmentResponseDto,
  AssignResidentDto,
  AvailableResidentDto,
  ListApartmentsQueryDto,
} from './dto/residency.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';
import { ApiPaginatedResponse } from '../../infrastructure/documentation/decorators/api-paginated-response.decorator';

// decorators
import { Audit } from '../../common/decorators/audit.decorator';
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// constant
import * as ENDPOINTS from './constants/residency.endpoints.json';
import * as AUDIT from './constants/residency.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

@ApiTags(ENDPOINTS.CONTROLLER_PATH)
@Controller(ENDPOINTS.CONTROLLER_PATH)
export class ResidencyController {
  constructor(private readonly residencyService: ResidencyService) {}

  @Get(ENDPOINTS.LIST)
  @ApiSwaggerResponse(API_OPERATION.LIST, API_ERRORS.LIST)
  @ApiPaginatedResponse(ApartmentResponseDto)
  @RequirePermission(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.VIEW)
  list(@Query() query: ListApartmentsQueryDto) {
    return this.residencyService.list(query);
  }

  @Get(ENDPOINTS.AVAILABLE_RESIDENTS)
  @ApiSwaggerResponse(API_OPERATION.AVAILABLE_RESIDENTS, API_ERRORS.AVAILABLE_RESIDENTS)
  @ApiOkResponse({ type: [AvailableResidentDto] })
  @RequirePermission(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.EDIT)
  availableResidents() {
    return this.residencyService.availableResidents();
  }

  @Post(ENDPOINTS.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, API_ERRORS.CREATE)
  @ApiCreatedResponse()
  @Audit({ action: AUDIT.CREATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.CREATE)
  create(@Body() body: ApartmentBodyDto) {
    return this.residencyService.create(body);
  }

  @Put(ENDPOINTS.UPDATE)
  @ApiSwaggerResponse(API_OPERATION.UPDATE, API_ERRORS.UPDATE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.UPDATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.EDIT)
  update(@Param('id', ParseIntPipe) id: number, @Body() body: ApartmentBodyDto) {
    return this.residencyService.update(id, body);
  }

  @Delete(ENDPOINTS.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.REMOVE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.DELETE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.residencyService.remove(id);
  }

  @Post(ENDPOINTS.ASSIGN)
  @ApiSwaggerResponse(API_OPERATION.ASSIGN, API_ERRORS.ASSIGN)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.ASSIGN, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.EDIT)
  assign(@Param('id', ParseIntPipe) id: number, @Body() body: AssignResidentDto) {
    return this.residencyService.assign(id, body);
  }

  @Delete(ENDPOINTS.UNASSIGN)
  @ApiSwaggerResponse(API_OPERATION.UNASSIGN, API_ERRORS.UNASSIGN)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.UNASSIGN, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.EDIT)
  unassign(@Param('id', ParseIntPipe) id: number, @Param('userId', ParseIntPipe) userId: number) {
    return this.residencyService.unassign(id, userId);
  }
}
