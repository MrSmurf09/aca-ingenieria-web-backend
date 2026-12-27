// libraries
import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { LogViewerService } from './log-viewer.service';

// dto
import {
  ListErrorsQueryDto,
  ListLogsQueryDto,
  LogDetailDto,
  LogErrorDetailDto,
  LogErrorItemDto,
  LogItemDto,
} from './dto/log-viewer.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';
import { ApiPaginatedResponse } from '../../infrastructure/documentation/decorators/api-paginated-response.decorator';

// decorators
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// constant
import * as ENDPOINTS from './constants/log-viewer.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

// Read-only: nothing here writes, so nothing carries @Audit (the viewer must not fill the trail it shows).
@ApiTags(ENDPOINTS.CONTROLLER_PATH)
@Controller(ENDPOINTS.CONTROLLER_PATH)
export class LogViewerController {
  constructor(private readonly logViewerService: LogViewerService) {}

  @Get(ENDPOINTS.LIST)
  @ApiSwaggerResponse(API_OPERATION.LIST, API_ERRORS.LIST)
  @ApiPaginatedResponse(LogItemDto)
  @RequirePermission(WORKSPACE_KEY.LOGS_ADMINISTRATION, ACTION_KEY.VIEW)
  list(@Query() query: ListLogsQueryDto) {
    return this.logViewerService.listActivity(query);
  }

  @Get(ENDPOINTS.MODULES)
  @ApiSwaggerResponse(API_OPERATION.MODULES, API_ERRORS.MODULES)
  @ApiOkResponse({ type: [String] })
  @RequirePermission(WORKSPACE_KEY.LOGS_ADMINISTRATION, ACTION_KEY.VIEW)
  modules() {
    return this.logViewerService.modules();
  }

  // `errors` routes come before `:id` so the word is never read as an id.
  @Get(ENDPOINTS.ERRORS)
  @ApiSwaggerResponse(API_OPERATION.ERRORS, API_ERRORS.ERRORS)
  @ApiPaginatedResponse(LogErrorItemDto)
  @RequirePermission(WORKSPACE_KEY.LOGS_ADMINISTRATION, ACTION_KEY.VIEW)
  listErrors(@Query() query: ListErrorsQueryDto) {
    return this.logViewerService.listErrors(query);
  }

  @Get(ENDPOINTS.ERROR_DETAIL)
  @ApiSwaggerResponse(API_OPERATION.ERROR_DETAIL, API_ERRORS.ERROR_DETAIL)
  @ApiOkResponse({ type: LogErrorDetailDto })
  @RequirePermission(WORKSPACE_KEY.LOGS_ADMINISTRATION, ACTION_KEY.VIEW)
  errorDetail(@Param('id', ParseIntPipe) id: number) {
    return this.logViewerService.errorDetail(id);
  }

  @Get(ENDPOINTS.DETAIL)
  @ApiSwaggerResponse(API_OPERATION.DETAIL, API_ERRORS.DETAIL)
  @ApiOkResponse({ type: LogDetailDto })
  @RequirePermission(WORKSPACE_KEY.LOGS_ADMINISTRATION, ACTION_KEY.VIEW)
  detail(@Param('id', ParseIntPipe) id: number) {
    return this.logViewerService.activityDetail(id);
  }
}
