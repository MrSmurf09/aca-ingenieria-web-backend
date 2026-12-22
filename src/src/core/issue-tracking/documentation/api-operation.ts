export const API_OPERATION = {
  LIST: {
    summary: 'List incidents',
    description: 'Every incident with INCIDENTS.MANAGE, otherwise only those the caller reported.',
  },
  FIND_ONE: { summary: 'Get an incident', description: 'With its comments, oldest first.' },
  CREATE: { summary: 'Report an incident', description: 'Creates an open incident.' },
  UPDATE: { summary: 'Update an incident', description: 'Only while open.' },
  CHANGE_STATUS: {
    summary: 'Change the status',
    description: 'Only with INCIDENTS.MANAGE, by the allowed transitions.',
  },
  COMMENT: { summary: 'Comment on an incident', description: 'Not on a closed incident.' },
  REMOVE: { summary: 'Delete an incident', description: 'Not while it is in progress.' },
};
