import { IncidentStatus } from '../../../repositories/incident/entities/incident.entity';

// Where an incident may go next. Closed is final; a resolved one can be reopened.
export const INCIDENT_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  open: ['in_progress', 'closed'],
  in_progress: ['resolved'],
  resolved: ['in_progress', 'closed'],
  closed: [],
};
