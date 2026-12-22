// libraries
import { HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { CommonAreaService } from '../../repositories/common-area/common-area.service';
import { ReservationService } from '../../repositories/reservation/reservation.service';

// dto
import { CommonAreaBodyDto, CommonAreaResponseDto } from './dto/booking.dto';

// utils
import { today } from './booking-clock';

// constant
import * as ERRORS from '../../repositories/common-area/constants/common-area.errors.json';

@Injectable()
export class CommonAreaAdminService {
  constructor(
    private readonly commonAreaService: CommonAreaService,
    private readonly reservationService: ReservationService
  ) {}

  async list(): Promise<CommonAreaResponseDto[]> {
    const areas = await this.commonAreaService.findAll();
    return areas.map(({ id, name, description, capacity, openTime, closeTime, requiresApproval, isActive }) => ({
      id,
      name,
      description,
      capacity,
      openTime: openTime.slice(0, 5),
      closeTime: closeTime.slice(0, 5),
      requiresApproval,
      isActive,
    }));
  }

  async create(body: CommonAreaBodyDto): Promise<{ id: number }> {
    this.assertHours(body);
    const { id } = await this.commonAreaService.create(body);
    return { id };
  }

  update(id: number, body: CommonAreaBodyDto): Promise<boolean> {
    this.assertHours(body);
    return this.commonAreaService.update(id, body);
  }

  async remove(id: number): Promise<boolean> {
    await this.commonAreaService.findOneOrThrow(id);
    if ((await this.reservationService.countUpcoming(id, today())) > 0) {
      throw new AppException(ERRORS.hasReservations, HttpStatus.CONFLICT);
    }
    await this.commonAreaService.remove(id);
    return true;
  }

  private assertHours({ openTime, closeTime }: CommonAreaBodyDto): void {
    if (closeTime <= openTime) throw new AppException(ERRORS.badHours, HttpStatus.BAD_REQUEST);
  }
}
