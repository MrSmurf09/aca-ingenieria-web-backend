// libraries
import { ApiProperty } from '@nestjs/swagger';

// entities
import { INCIDENT_PRIORITIES, INCIDENT_STATUSES } from '../../../repositories/incident/entities/incident.entity';
import { RESERVATION_STATUSES } from '../../../repositories/reservation/entities/reservation.entity';
import { VISIT_STATUSES } from '../../../repositories/visit/entities/visit.entity';
import type { IncidentPriority, IncidentStatus } from '../../../repositories/incident/entities/incident.entity';
import type { ReservationStatus } from '../../../repositories/reservation/entities/reservation.entity';
import type { VisitStatus } from '../../../repositories/visit/entities/visit.entity';

export class UpcomingVisitDto {
  @ApiProperty() id!: number;
  @ApiProperty() visitorName!: string;
  @ApiProperty() visitDate!: string;
  @ApiProperty({ enum: VISIT_STATUSES }) status!: VisitStatus;
  @ApiProperty() tower!: string;
  @ApiProperty() number!: string;
}

export class UpcomingReservationDto {
  @ApiProperty() id!: number;
  @ApiProperty() commonAreaName!: string;
  @ApiProperty() date!: string;
  @ApiProperty() startTime!: string;
  @ApiProperty() endTime!: string;
  @ApiProperty({ enum: RESERVATION_STATUSES }) status!: ReservationStatus;
  @ApiProperty() tower!: string;
  @ApiProperty() number!: string;
}

export class RecentIncidentDto {
  @ApiProperty() id!: number;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: INCIDENT_PRIORITIES }) priority!: IncidentPriority;
  @ApiProperty({ enum: INCIDENT_STATUSES }) status!: IncidentStatus;
  @ApiProperty() createdAt!: string;
}

export class VisitsSummaryDto {
  @ApiProperty({ description: 'Announced for today and not yet inside.' }) today!: number;
  @ApiProperty({ description: 'Inside right now.' }) inside!: number;
  @ApiProperty({ type: [UpcomingVisitDto] }) upcoming!: UpcomingVisitDto[];
}

export class ReservationsSummaryDto {
  @ApiProperty({ description: 'Waiting for approval.' }) pending!: number;
  @ApiProperty({ required: false, description: 'Only with RESERVATIONS.MANAGE: the day’s reservations.' })
  today?: number;
  @ApiProperty({ type: [UpcomingReservationDto] }) upcoming!: UpcomingReservationDto[];
}

export class IncidentsSummaryDto {
  @ApiProperty() open!: number;
  @ApiProperty() inProgress!: number;
  @ApiProperty({ type: [RecentIncidentDto] }) recent!: RecentIncidentDto[];
}

export class ApartmentsSummaryDto {
  @ApiProperty() total!: number;
  @ApiProperty() withoutResidents!: number;
}

export class DashboardSummaryDto {
  @ApiProperty({ required: false, type: VisitsSummaryDto }) visits?: VisitsSummaryDto;
  @ApiProperty({ required: false, type: ReservationsSummaryDto }) reservations?: ReservationsSummaryDto;
  @ApiProperty({ required: false, type: IncidentsSummaryDto }) incidents?: IncidentsSummaryDto;
  @ApiProperty({ required: false, type: ApartmentsSummaryDto }) apartments?: ApartmentsSummaryDto;
}
