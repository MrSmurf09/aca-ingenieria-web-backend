// libraries
import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { DashboardService } from './dashboard.service';

// dto
import { DashboardSummaryDto } from './dto/dashboard.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// decorators
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// strategies
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';

// constant
import * as ENDPOINTS from './constants/dashboard.endpoints.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

@ApiTags(ENDPOINTS.CONTROLLER_PATH)
@Controller(ENDPOINTS.CONTROLLER_PATH)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get(ENDPOINTS.SUMMARY)
  @ApiSwaggerResponse(API_OPERATION.SUMMARY, API_ERRORS.SUMMARY)
  @ApiOkResponse({ type: DashboardSummaryDto })
  @RequirePermission(WORKSPACE_KEY.HOME, ACTION_KEY.VIEW)
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboardService.summary(user.id);
  }
}
