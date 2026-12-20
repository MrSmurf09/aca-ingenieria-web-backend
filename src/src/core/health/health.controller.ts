// libraries
import { Controller, Get, UseFilters } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';

// services
import { HealthService } from './health.service';

// decorator
import { SkipMaintenance } from '../maintenance/skip-maintenance.decorator';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';

// documentation
import { API_OPERATION } from './documentation/api-operation';

// filters
import { ReadinessExceptionFilter } from './filters/readiness-exception.filter';

// interface
import { HealthResponse, ReadyResponse, UnavailableResponse } from './health.interface';

// constant
import * as CONSTANTS_ENDPOINTS_HEALTH from './constants/health.endpoints.json';

@ApiTags('health')
@SkipMaintenance()
@Controller()
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get(CONSTANTS_ENDPOINTS_HEALTH.HEALTH)
  @ApiSwaggerResponse(API_OPERATION.HEALTH)
  @ApiOkResponse({ type: HealthResponse })
  check(): HealthResponse {
    return this.healthService.check();
  }

  @Get(CONSTANTS_ENDPOINTS_HEALTH.READY)
  @ApiSwaggerResponse(API_OPERATION.READY)
  @ApiOkResponse({ type: ReadyResponse })
  @ApiServiceUnavailableResponse({ type: UnavailableResponse })
  @UseFilters(ReadinessExceptionFilter)
  ready(): Promise<ReadyResponse> {
    return this.healthService.ready();
  }
}
