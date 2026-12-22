export const API_OPERATION = {
  LIST: {
    summary: 'List visits',
    description: 'Visits the caller can see: every one with VISITS.MANAGE, otherwise those of their apartment.',
  },
  CREATE: { summary: 'Announce a visit', description: 'Creates an expected visit.' },
  UPDATE: { summary: 'Update a visit', description: 'Only while expected.' },
  CANCEL: { summary: 'Cancel a visit', description: 'Only while expected.' },
  CHECK_IN: { summary: 'Register the entry', description: 'On the day of the visit, from expected to inside.' },
  CHECK_OUT: { summary: 'Register the exit', description: 'From inside to left.' },
  REMOVE: { summary: 'Delete a visit', description: 'Not while the visitor is inside.' },
};
