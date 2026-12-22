// libraries
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';

// services
import { BookingService } from './booking.service';

// dto
import { ListReservationsQueryDto, ReservationBodyDto, ReservationResponseDto } from './dto/booking.dto';

// swagger
import { API_OPERATION } from './documentation/api-operation';
import { RESERVATION_API_ERRORS } from './documentation/api-errors';
import { ApiSwaggerResponse } from '../../infrastructure/documentation/decorators/swagger-decorator';
import { ApiPaginatedResponse } from '../../infrastructure/documentation/decorators/api-paginated-response.decorator';

// decorators
import { Audit } from '../../common/decorators/audit.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthenticatedUser } from '../../common/strategies/jwt.strategy.service';
import { RequirePermission } from '../permissions-resolver/require-permission.decorator';

// constant
import * as ENDPOINTS from './constants/reservation.endpoints.json';
import * as AUDIT from './constants/reservation.audit.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

@ApiTags(ENDPOINTS.CONTROLLER_PATH)
@Controller(ENDPOINTS.CONTROLLER_PATH)
export class ReservationController {
  constructor(private readonly bookingService: BookingService) {}

  @Get(ENDPOINTS.LIST)
  @ApiSwaggerResponse(API_OPERATION.LIST, RESERVATION_API_ERRORS.LIST)
  @ApiPaginatedResponse(ReservationResponseDto)
  @RequirePermission(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.VIEW)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListReservationsQueryDto) {
    return this.bookingService.list(user.id, query);
  }

  @Post(ENDPOINTS.CREATE)
  @ApiSwaggerResponse(API_OPERATION.CREATE, RESERVATION_API_ERRORS.CREATE)
  @ApiCreatedResponse()
  @Audit({ action: AUDIT.CREATE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.CREATE)
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: ReservationBodyDto) {
    return this.bookingService.create(user.id, body);
  }

  @Post(ENDPOINTS.CANCEL)
  @ApiSwaggerResponse(API_OPERATION.CANCEL, RESERVATION_API_ERRORS.CANCEL)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.CANCEL, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.EDIT)
  cancel(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.bookingService.cancel(user.id, id);
  }

  @Post(ENDPOINTS.APPROVE)
  @ApiSwaggerResponse(API_OPERATION.APPROVE, RESERVATION_API_ERRORS.APPROVE)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.APPROVE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.EDIT)
  approve(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.bookingService.decide(user.id, id, 'approved');
  }

  @Post(ENDPOINTS.REJECT)
  @ApiSwaggerResponse(API_OPERATION.REJECT, RESERVATION_API_ERRORS.REJECT)
  @ApiCreatedResponse({ type: Boolean })
  @Audit({ action: AUDIT.REJECT, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.EDIT)
  reject(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseIntPipe) id: number) {
    return this.bookingService.decide(user.id, id, 'rejected');
  }

  @Delete(ENDPOINTS.REMOVE)
  @ApiSwaggerResponse(API_OPERATION.REMOVE, RESERVATION_API_ERRORS.REMOVE)
  @ApiOkResponse({ type: Boolean })
  @Audit({ action: AUDIT.REMOVE, module: AUDIT.MODULE })
  @RequirePermission(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.DELETE)
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.bookingService.remove(id);
  }
}
