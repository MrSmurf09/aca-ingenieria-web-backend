// libraries
import { ForbiddenException, HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { ApartmentService } from '../../repositories/apartment/apartment.service';
import { ApartmentResidentService } from '../../repositories/apartment-resident/apartment-resident.service';
import { CommonAreaService } from '../../repositories/common-area/common-area.service';
import { ReservationService } from '../../repositories/reservation/reservation.service';
import { PermissionsResolverService } from '../permissions-resolver/permissions-resolver.service';

// dto
import { PaginatedResponseDto } from '../../common/dto/pagination.dto';
import { ListReservationsQueryDto, ReservationBodyDto, ReservationResponseDto } from './dto/booking.dto';

// entities
import { ReservationEntity } from '../../repositories/reservation/entities/reservation.entity';

// utils
import { timeNow, today } from './booking-clock';

// constant
import * as ERRORS from '../../repositories/reservation/constants/reservation.errors.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const MANAGE_PERMISSION = `${WORKSPACE_KEY.RESERVATIONS}.${ACTION_KEY.MANAGE}`;

type Scope = { manages: true } | { manages: false; apartmentId: number | null };

@Injectable()
export class BookingService {
  constructor(
    private readonly reservationService: ReservationService,
    private readonly commonAreaService: CommonAreaService,
    private readonly apartmentService: ApartmentService,
    private readonly residentService: ApartmentResidentService,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  async list(userId: number, query: ListReservationsQueryDto): Promise<PaginatedResponseDto<ReservationResponseDto>> {
    const scope = await this.scopeOf(userId);
    const { page, limit, status } = query;
    if (!scope.manages && scope.apartmentId === null) return { items: [], total: 0, page, limit };
    const [reservations, total] = await this.reservationService.findPage(page, limit, {
      ...(status && { status }),
      ...(!scope.manages && { apartmentId: scope.apartmentId! }),
    });
    return { items: await this.label(reservations), total, page, limit };
  }

  async create(userId: number, body: ReservationBodyDto): Promise<{ id: number }> {
    const scope = await this.scopeOf(userId);
    let apartmentId: number;
    if (scope.manages) {
      if (!body.apartmentId) throw new AppException(ERRORS.apartmentRequired, HttpStatus.BAD_REQUEST);
      apartmentId = (await this.apartmentService.findOneOrThrow(body.apartmentId)).id;
    } else {
      if (scope.apartmentId === null) throw new AppException(ERRORS.noApartment, HttpStatus.CONFLICT);
      apartmentId = scope.apartmentId;
    }
    const { commonAreaId, date, startTime, endTime } = body;
    const area = await this.commonAreaService.findOneOrThrow(commonAreaId);
    if (!area.isActive) throw new AppException(ERRORS.inactiveArea, HttpStatus.CONFLICT);
    if (endTime <= startTime || startTime < area.openTime.slice(0, 5) || endTime > area.closeTime.slice(0, 5)) {
      throw new AppException(ERRORS.outOfHours, HttpStatus.BAD_REQUEST);
    }
    if (date < today() || (date === today() && startTime <= timeNow())) {
      throw new AppException(ERRORS.past, HttpStatus.BAD_REQUEST);
    }
    const { id } = await this.reservationService.createIfFree({
      commonAreaId,
      apartmentId,
      createdById: userId,
      date,
      startTime,
      endTime,
      status: area.requiresApproval ? 'pending' : 'approved',
    });
    return { id };
  }

  async cancel(userId: number, id: number): Promise<boolean> {
    const scope = await this.scopeOf(userId);
    // Another apartment's reservation does not exist for a resident; 0 matches no row.
    await this.reservationService.findOneOrThrow(id, scope.manages ? undefined : (scope.apartmentId ?? 0));
    await this.reservationService.transition(id, ['pending', 'approved'], 'cancelled');
    return true;
  }

  async decide(userId: number, id: number, status: 'approved' | 'rejected'): Promise<boolean> {
    if (!(await this.scopeOf(userId)).manages) throw new ForbiddenException();
    await this.reservationService.findOneOrThrow(id);
    await this.reservationService.transition(id, ['pending'], status);
    return true;
  }

  async remove(id: number): Promise<boolean> {
    await this.reservationService.findOneOrThrow(id);
    await this.reservationService.remove(id);
    return true;
  }

  private async scopeOf(userId: number): Promise<Scope> {
    const permissions = await this.permissionsResolverService.getEffectivePermissionKeys(userId);
    if (permissions.has(MANAGE_PERMISSION)) return { manages: true };
    const link = await this.residentService.findByUser(userId);
    return { manages: false, apartmentId: link?.apartmentId ?? null };
  }

  private async label(reservations: ReservationEntity[]): Promise<ReservationResponseDto[]> {
    const unique = (ids: number[]) => [...new Set(ids)];
    const [areas, apartments] = await Promise.all([
      this.commonAreaService.findByIds(unique(reservations.map((item) => item.commonAreaId))),
      this.apartmentService.findByIds(unique(reservations.map((item) => item.apartmentId))),
    ]);
    return reservations.map((item) => {
      const apartment = apartments.find(({ id }) => id === item.apartmentId);
      return {
        id: item.id,
        commonAreaId: item.commonAreaId,
        commonAreaName: areas.find(({ id }) => id === item.commonAreaId)?.name ?? '',
        tower: apartment?.tower ?? '',
        number: apartment?.number ?? '',
        date: item.date,
        startTime: item.startTime.slice(0, 5),
        endTime: item.endTime.slice(0, 5),
        status: item.status,
      };
    });
  }
}
