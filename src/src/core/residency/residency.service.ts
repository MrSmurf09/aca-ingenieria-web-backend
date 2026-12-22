// libraries
import { HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { ApartmentService } from '../../repositories/apartment/apartment.service';
import { ApartmentResidentService } from '../../repositories/apartment-resident/apartment-resident.service';
import { UserService } from '../../repositories/user/user.service';

// dto
import { PaginatedResponseDto } from '../../common/dto/pagination.dto';
import {
  ApartmentBodyDto,
  ApartmentResponseDto,
  AssignResidentDto,
  AvailableResidentDto,
  ListApartmentsQueryDto,
  ResidentDto,
} from './dto/residency.dto';

// constant
import * as ERRORS from '../../repositories/apartment/constants/apartment.errors.json';

export const RESIDENT_ROLE_KEY = 'resident';

@Injectable()
export class ResidencyService {
  constructor(
    private readonly apartmentService: ApartmentService,
    private readonly residentService: ApartmentResidentService,
    private readonly userService: UserService
  ) {}

  async list(query: ListApartmentsQueryDto): Promise<PaginatedResponseDto<ApartmentResponseDto>> {
    const [apartments, total] = await this.apartmentService.findPage(query.page, query.limit, query.search);
    const links = await this.residentService.findByApartments(apartments.map((apartment) => apartment.id));
    const residents = await Promise.all(
      links.map(async ({ apartmentId, userId, relation }): Promise<ResidentDto & { apartmentId: number }> => {
        const { name, email } = await this.userService.findOneForAdmin(userId);
        return { apartmentId, userId, name, email, relation };
      })
    );
    const items = apartments.map(({ id, tower, number, floor, isActive }) => ({
      id,
      tower,
      number,
      floor,
      isActive,
      residents: residents
        .filter((resident) => resident.apartmentId === id)
        .map(({ userId, name, email, relation }) => ({ userId, name, email, relation })),
    }));
    return { items, total, page: query.page, limit: query.limit };
  }

  // Users with the resident role who do not live in any apartment yet.
  async availableResidents(): Promise<AvailableResidentDto[]> {
    const { items } = await this.userService.listUsers({
      page: 1,
      limit: 100,
      order: 'ASC',
      sortBy: 'name',
      roleKeys: [RESIDENT_ROLE_KEY],
    });
    const assigned = new Set(await this.residentService.findAssignedUserIds());
    return items.filter((user) => !assigned.has(user.id)).map(({ id, name, email }) => ({ id, name, email }));
  }

  async create(body: ApartmentBodyDto): Promise<{ id: number }> {
    const { id } = await this.apartmentService.create(body);
    return { id };
  }

  update(id: number, body: ApartmentBodyDto): Promise<boolean> {
    return this.apartmentService.update(id, body);
  }

  async remove(id: number): Promise<boolean> {
    await this.apartmentService.findOneOrThrow(id);
    const links = await this.residentService.findByApartments([id]);
    if (links.length > 0) throw new AppException(ERRORS.hasResidents, HttpStatus.CONFLICT);
    await this.apartmentService.remove(id);
    return true;
  }

  async assign(apartmentId: number, { userId, relation }: AssignResidentDto): Promise<boolean> {
    await this.apartmentService.findOneOrThrow(apartmentId);
    const user = await this.userService.findOneForAdmin(userId);
    if (user.roleKey !== RESIDENT_ROLE_KEY) throw new AppException(ERRORS.userIsNotResident, HttpStatus.BAD_REQUEST);
    await this.residentService.assign(apartmentId, userId, relation);
    return true;
  }

  async unassign(apartmentId: number, userId: number): Promise<boolean> {
    await this.residentService.unassign(apartmentId, userId);
    return true;
  }
}
