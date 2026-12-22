// libraries
import { Injectable } from '@nestjs/common';

// services
import { ApartmentService } from '../../repositories/apartment/apartment.service';
import { ApartmentResidentService } from '../../repositories/apartment-resident/apartment-resident.service';
import { CommonAreaService } from '../../repositories/common-area/common-area.service';
import { IncidentService } from '../../repositories/incident/incident.service';
import { ReservationService } from '../../repositories/reservation/reservation.service';
import { VisitService } from '../../repositories/visit/visit.service';
import { PermissionsResolverService } from '../permissions-resolver/permissions-resolver.service';

// dto
import {
  ApartmentsSummaryDto,
  DashboardSummaryDto,
  IncidentsSummaryDto,
  ReservationsSummaryDto,
  VisitsSummaryDto,
} from './dto/dashboard.dto';

// clock
import { today } from '../booking/booking-clock';

// constant
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';

// Lists on the panel are short on purpose; the rest is in each module.
const LIST_SIZE = 5;

const key = (workspace: string, action: string) => `${workspace}.${action}`;

@Injectable()
export class DashboardService {
  constructor(
    private readonly visitService: VisitService,
    private readonly reservationService: ReservationService,
    private readonly incidentService: IncidentService,
    private readonly apartmentService: ApartmentService,
    private readonly commonAreaService: CommonAreaService,
    private readonly residentService: ApartmentResidentService,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  async summary(userId: number): Promise<DashboardSummaryDto> {
    const permissions = await this.permissionsResolverService.getEffectivePermissionKeys(userId);
    const can = (workspace: string, action: string) => permissions.has(key(workspace, action));
    const manages = (workspace: string) => can(workspace, ACTION_KEY.MANAGE);

    // Who lives where only matters to those who do not see everything.
    const needsApartment =
      (can(WORKSPACE_KEY.VISITS, ACTION_KEY.VIEW) && !manages(WORKSPACE_KEY.VISITS)) ||
      (can(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.VIEW) && !manages(WORKSPACE_KEY.RESERVATIONS));
    const apartmentId = needsApartment ? ((await this.residentService.findByUser(userId))?.apartmentId ?? null) : null;

    const [visits, reservations, incidents, apartments] = await Promise.all([
      can(WORKSPACE_KEY.VISITS, ACTION_KEY.VIEW)
        ? this.visitsSection(manages(WORKSPACE_KEY.VISITS), apartmentId)
        : undefined,
      can(WORKSPACE_KEY.RESERVATIONS, ACTION_KEY.VIEW)
        ? this.reservationsSection(manages(WORKSPACE_KEY.RESERVATIONS), apartmentId)
        : undefined,
      can(WORKSPACE_KEY.INCIDENTS, ACTION_KEY.VIEW)
        ? this.incidentsSection(manages(WORKSPACE_KEY.INCIDENTS) ? undefined : userId)
        : undefined,
      // The gate can see the apartments but does not assign residents: this count is for those who can.
      can(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.VIEW) && can(WORKSPACE_KEY.APARTMENTS, ACTION_KEY.EDIT)
        ? this.apartmentsSection()
        : undefined,
    ]);

    return {
      ...(visits && { visits }),
      ...(reservations && { reservations }),
      ...(incidents && { incidents }),
      ...(apartments && { apartments }),
    };
  }

  // `scope` is `undefined` for those who see everything, an apartment id for the rest, `null` when they have none.
  private async visitsSection(manages: boolean, apartmentId: number | null): Promise<VisitsSummaryDto> {
    if (!manages && apartmentId === null) return { today: 0, inside: 0, upcoming: [] };
    const scope = manages ? undefined : apartmentId!;
    const day = today();
    const narrow = scope === undefined ? {} : { apartmentId: scope };
    const [announced, inside, upcoming] = await Promise.all([
      this.visitService.countByFilter({ status: 'expected', visitDate: day, ...narrow }),
      this.visitService.countByFilter({ status: 'inside', ...narrow }),
      this.visitService.findUpcoming(day, LIST_SIZE, scope),
    ]);
    const apartments = await this.apartmentService.findByIds([...new Set(upcoming.map((visit) => visit.apartmentId))]);
    return {
      today: announced,
      inside,
      upcoming: upcoming.map((visit) => {
        const apartment = apartments.find(({ id }) => id === visit.apartmentId);
        return {
          id: visit.id,
          visitorName: visit.visitorName,
          visitDate: visit.visitDate,
          status: visit.status,
          tower: apartment?.tower ?? '',
          number: apartment?.number ?? '',
        };
      }),
    };
  }

  private async reservationsSection(manages: boolean, apartmentId: number | null): Promise<ReservationsSummaryDto> {
    if (!manages && apartmentId === null) return { pending: 0, upcoming: [] };
    const scope = manages ? undefined : apartmentId!;
    const day = today();
    const narrow = scope === undefined ? {} : { apartmentId: scope };
    const [pending, onTheDay, upcoming] = await Promise.all([
      this.reservationService.countByFilter({ statuses: ['pending'], ...narrow }),
      manages ? this.reservationService.countByFilter({ statuses: ['pending', 'approved'], date: day }) : undefined,
      this.reservationService.findUpcoming(day, LIST_SIZE, scope),
    ]);
    const [areas, apartments] = await Promise.all([
      this.commonAreaService.findByIds([...new Set(upcoming.map((item) => item.commonAreaId))]),
      this.apartmentService.findByIds([...new Set(upcoming.map((item) => item.apartmentId))]),
    ]);
    return {
      pending,
      ...(onTheDay !== undefined && { today: onTheDay }),
      upcoming: upcoming.map((item) => {
        const apartment = apartments.find(({ id }) => id === item.apartmentId);
        return {
          id: item.id,
          commonAreaName: areas.find(({ id }) => id === item.commonAreaId)?.name ?? '',
          date: item.date,
          startTime: item.startTime.slice(0, 5),
          endTime: item.endTime.slice(0, 5),
          status: item.status,
          tower: apartment?.tower ?? '',
          number: apartment?.number ?? '',
        };
      }),
    };
  }

  private async incidentsSection(reportedById: number | undefined): Promise<IncidentsSummaryDto> {
    const narrow = reportedById === undefined ? {} : { reportedById };
    const [open, inProgress, recent] = await Promise.all([
      this.incidentService.countByFilter({ status: 'open', ...narrow }),
      this.incidentService.countByFilter({ status: 'in_progress', ...narrow }),
      this.incidentService.findRecentOpen(LIST_SIZE, reportedById),
    ]);
    return {
      open,
      inProgress,
      recent: recent.map(({ id, title, priority, status, createdAt }) => ({
        id,
        title,
        priority,
        status,
        createdAt,
      })),
    };
  }

  private async apartmentsSection(): Promise<ApartmentsSummaryDto> {
    const [total, withoutResidents] = await Promise.all([
      this.apartmentService.countAll(),
      this.apartmentService.countWithoutResidents(),
    ]);
    return { total, withoutResidents };
  }
}
