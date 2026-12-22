// libraries
import { ForbiddenException, HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { ApartmentService } from '../../repositories/apartment/apartment.service';
import { ApartmentResidentService } from '../../repositories/apartment-resident/apartment-resident.service';
import { VisitService } from '../../repositories/visit/visit.service';
import { PermissionsResolverService } from '../permissions-resolver/permissions-resolver.service';

// dto
import { PaginatedResponseDto } from '../../common/dto/pagination.dto';
import { ListVisitsQueryDto, VisitBodyDto, VisitResponseDto } from './dto/visit-control.dto';

// entities
import { VisitEntity } from '../../repositories/visit/entities/visit.entity';

// constant
import * as ERRORS from '../../repositories/visit/constants/visit.errors.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

const MANAGE_PERMISSION = `${WORKSPACE_KEY.VISITS}.${ACTION_KEY.MANAGE}`;

// The day as people in the building see it, whatever the server's time zone.
export const todayInBogota = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());

// What the caller may reach: every apartment, or only their own.
type Scope = { manages: true; apartmentId?: undefined } | { manages: false; apartmentId: number | null };

@Injectable()
export class VisitControlService {
  constructor(
    private readonly visitService: VisitService,
    private readonly apartmentService: ApartmentService,
    private readonly residentService: ApartmentResidentService,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  async list(userId: number, query: ListVisitsQueryDto): Promise<PaginatedResponseDto<VisitResponseDto>> {
    const scope = await this.scopeOf(userId);
    const { page, limit, search, status, date } = query;
    if (!scope.manages && scope.apartmentId === null) return { items: [], total: 0, page, limit };
    const [visits, total] = await this.visitService.findPage(page, limit, {
      search,
      status,
      date,
      ...(!scope.manages && { apartmentId: scope.apartmentId! }),
    });
    return { items: await this.label(visits), total, page, limit };
  }

  async create(userId: number, body: VisitBodyDto): Promise<{ id: number }> {
    const scope = await this.scopeOf(userId);
    this.assertNotPast(body.visitDate);
    let apartmentId: number;
    if (scope.manages) {
      if (!body.apartmentId) throw new AppException(ERRORS.apartmentRequired, HttpStatus.BAD_REQUEST);
      apartmentId = (await this.apartmentService.findOneOrThrow(body.apartmentId)).id;
    } else {
      if (scope.apartmentId === null) throw new AppException(ERRORS.noApartment, HttpStatus.CONFLICT);
      apartmentId = scope.apartmentId;
    }
    const { id } = await this.visitService.create({ ...this.visitorData(body), apartmentId, createdById: userId });
    return { id };
  }

  async update(userId: number, id: number, body: VisitBodyDto): Promise<boolean> {
    await this.findReachable(userId, id);
    this.assertNotPast(body.visitDate);
    await this.visitService.transition(id, 'expected', this.visitorData(body));
    return true;
  }

  async cancel(userId: number, id: number): Promise<boolean> {
    await this.findReachable(userId, id);
    await this.visitService.transition(id, 'expected', { status: 'cancelled' });
    return true;
  }

  async checkIn(userId: number, id: number): Promise<boolean> {
    const visit = await this.findReachable(userId, id, true);
    if (visit.status === 'expected' && visit.visitDate !== todayInBogota()) {
      throw new AppException(ERRORS.notToday, HttpStatus.CONFLICT);
    }
    await this.visitService.transition(id, 'expected', { status: 'inside', checkedInAt: new Date() });
    return true;
  }

  async checkOut(userId: number, id: number): Promise<boolean> {
    await this.findReachable(userId, id, true);
    await this.visitService.transition(id, 'inside', { status: 'left', checkedOutAt: new Date() });
    return true;
  }

  async remove(userId: number, id: number): Promise<boolean> {
    await this.findReachable(userId, id);
    // Never with the visitor inside. Only the gate and admins may erase a finished visit: it is their entry and exit record.
    const scope = await this.scopeOf(userId);
    await this.visitService.remove(id, scope.manages ? ['expected', 'cancelled', 'left'] : ['expected', 'cancelled']);
    return true;
  }

  private async scopeOf(userId: number): Promise<Scope> {
    const permissions = await this.permissionsResolverService.getEffectivePermissionKeys(userId);
    if (permissions.has(MANAGE_PERMISSION)) return { manages: true };
    const link = await this.residentService.findByUser(userId);
    return { manages: false, apartmentId: link?.apartmentId ?? null };
  }

  // Someone else's visit answers 404, the same as one that does not exist. The gate actions also need MANAGE (403).
  private async findReachable(userId: number, id: number, needsManage = false): Promise<VisitEntity> {
    const scope = await this.scopeOf(userId);
    if (needsManage && !scope.manages) throw new ForbiddenException();
    if (scope.manages) return this.visitService.findOneOrThrow(id);
    // No apartment reaches nothing: 0 matches no row.
    return this.visitService.findOneOrThrow(id, scope.apartmentId ?? 0);
  }

  private assertNotPast(day: string): void {
    if (day < todayInBogota()) throw new AppException(ERRORS.pastDate, HttpStatus.BAD_REQUEST);
  }

  private visitorData({ visitorName, visitorDocument, vehiclePlate, visitDate }: VisitBodyDto) {
    return {
      visitorName: visitorName.trim(),
      visitorDocument: visitorDocument.trim(),
      vehiclePlate: vehiclePlate?.trim().toUpperCase() || null,
      visitDate,
    };
  }

  private async label(visits: VisitEntity[]): Promise<VisitResponseDto[]> {
    const apartments = await this.apartmentService.findByIds([...new Set(visits.map((visit) => visit.apartmentId))]);
    const byId = new Map(apartments.map((apartment) => [apartment.id, apartment]));
    return visits.map((visit) => ({
      id: visit.id,
      apartmentId: visit.apartmentId,
      tower: byId.get(visit.apartmentId)?.tower ?? '',
      number: byId.get(visit.apartmentId)?.number ?? '',
      visitorName: visit.visitorName,
      visitorDocument: visit.visitorDocument,
      vehiclePlate: visit.vehiclePlate,
      visitDate: visit.visitDate,
      status: visit.status,
      checkedInAt: visit.checkedInAt,
      checkedOutAt: visit.checkedOutAt,
    }));
  }
}
