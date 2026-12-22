// libraries
import { ForbiddenException, HttpStatus, Injectable } from '@nestjs/common';

// exceptions
import { AppException } from '../../common/exceptions/app.exception';

// services
import { ApartmentService } from '../../repositories/apartment/apartment.service';
import { ApartmentResidentService } from '../../repositories/apartment-resident/apartment-resident.service';
import { IncidentService } from '../../repositories/incident/incident.service';
import { IncidentCommentService } from '../../repositories/incident-comment/incident-comment.service';
import { UserService } from '../../repositories/user/user.service';
import { PermissionsResolverService } from '../permissions-resolver/permissions-resolver.service';

// dto
import { PaginatedResponseDto } from '../../common/dto/pagination.dto';
import {
  ChangeStatusDto,
  CommentBodyDto,
  IncidentBodyDto,
  IncidentDetailDto,
  IncidentResponseDto,
  ListIncidentsQueryDto,
} from './dto/issue-tracking.dto';

// entities
import { IncidentEntity } from '../../repositories/incident/entities/incident.entity';

// constant
import * as ERRORS from '../../repositories/incident/constants/incident.errors.json';
import * as WORKSPACE_KEY from '../../common/constants/global/workspace-keys.json';
import * as ACTION_KEY from '../../common/constants/global/action-keys.json';
import { INCIDENT_TRANSITIONS } from './constants/issue-tracking.transitions';

const MANAGE_PERMISSION = `${WORKSPACE_KEY.INCIDENTS}.${ACTION_KEY.MANAGE}`;

@Injectable()
export class IssueTrackingService {
  constructor(
    private readonly incidentService: IncidentService,
    private readonly commentService: IncidentCommentService,
    private readonly apartmentService: ApartmentService,
    private readonly residentService: ApartmentResidentService,
    private readonly userService: UserService,
    private readonly permissionsResolverService: PermissionsResolverService
  ) {}

  async list(userId: number, query: ListIncidentsQueryDto): Promise<PaginatedResponseDto<IncidentResponseDto>> {
    const manages = await this.manages(userId);
    const { page, limit, search, status, priority } = query;
    const [incidents, total] = await this.incidentService.findPage(page, limit, {
      search,
      status,
      priority,
      ...(!manages && { reportedById: userId }),
    });
    return { items: await this.label(incidents), total, page, limit };
  }

  async findOne(userId: number, id: number): Promise<IncidentDetailDto> {
    const incident = await this.findReachable(userId, id);
    const [item] = await this.label([incident]);
    const comments = await this.commentService.findByIncident(id);
    const names = await this.userService.findNamesByIds(comments.map((comment) => comment.authorId));
    return {
      ...item,
      comments: comments.map(({ id: commentId, authorId, body, createdAt }) => ({
        id: commentId,
        authorId,
        authorName: names.get(authorId) ?? '',
        body,
        createdAt,
      })),
    };
  }

  async create(userId: number, body: IncidentBodyDto): Promise<{ id: number }> {
    let apartmentId: number | null;
    if (await this.manages(userId)) {
      apartmentId = body.apartmentId ? (await this.apartmentService.findOneOrThrow(body.apartmentId)).id : null;
    } else {
      apartmentId = (await this.residentService.findByUser(userId))?.apartmentId ?? null;
    }
    const { id } = await this.incidentService.create({
      ...this.incidentData(body),
      apartmentId,
      reportedById: userId,
    });
    return { id };
  }

  async update(userId: number, id: number, body: IncidentBodyDto): Promise<boolean> {
    await this.findReachable(userId, id);
    await this.incidentService.transition(id, 'open', this.incidentData(body));
    return true;
  }

  async changeStatus(userId: number, id: number, { status }: ChangeStatusDto): Promise<boolean> {
    const incident = await this.findReachable(userId, id, true);
    if (!INCIDENT_TRANSITIONS[incident.status].includes(status)) {
      throw new AppException(ERRORS.badTransition, HttpStatus.CONFLICT);
    }
    await this.incidentService.transition(id, incident.status, { status });
    return true;
  }

  async comment(userId: number, id: number, { body }: CommentBodyDto): Promise<{ id: number }> {
    const incident = await this.findReachable(userId, id);
    if (incident.status === 'closed') throw new AppException(ERRORS.wrongStatus, HttpStatus.CONFLICT);
    const { id: commentId } = await this.commentService.create(id, userId, body.trim());
    return { id: commentId };
  }

  async remove(userId: number, id: number): Promise<boolean> {
    await this.findReachable(userId, id);
    await this.incidentService.remove(id, ['open', 'resolved', 'closed']);
    return true;
  }

  private manages(userId: number): Promise<boolean> {
    return this.permissionsResolverService
      .getEffectivePermissionKeys(userId)
      .then((permissions) => permissions.has(MANAGE_PERMISSION));
  }

  // Someone else's incident answers 404, the same as one that does not exist. Changing the status needs MANAGE (403).
  private async findReachable(userId: number, id: number, needsManage = false): Promise<IncidentEntity> {
    const manages = await this.manages(userId);
    if (needsManage && !manages) throw new ForbiddenException();
    return this.incidentService.findOneOrThrow(id, manages ? undefined : userId);
  }

  private incidentData({ title, description, priority }: IncidentBodyDto) {
    return { title: title.trim(), description: description.trim(), priority };
  }

  private async label(incidents: IncidentEntity[]): Promise<IncidentResponseDto[]> {
    const apartmentIds = [
      ...new Set(incidents.flatMap(({ apartmentId }) => (apartmentId === null ? [] : [apartmentId]))),
    ];
    const apartments = await this.apartmentService.findByIds(apartmentIds);
    const byApartment = new Map(apartments.map((apartment) => [apartment.id, apartment]));
    const names = await this.userService.findNamesByIds(incidents.map(({ reportedById }) => reportedById));
    return incidents.map((incident) => {
      const apartment = incident.apartmentId === null ? undefined : byApartment.get(incident.apartmentId);
      return {
        id: incident.id,
        title: incident.title,
        description: incident.description,
        priority: incident.priority,
        status: incident.status,
        apartmentId: incident.apartmentId,
        tower: apartment?.tower ?? null,
        number: apartment?.number ?? null,
        reportedById: incident.reportedById,
        reporterName: names.get(incident.reportedById) ?? '',
        createdAt: incident.createdAt,
      };
    });
  }
}
