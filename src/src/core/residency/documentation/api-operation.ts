export const API_OPERATION = {
  LIST: {
    summary: 'List apartments',
    description: 'Paged apartments with their residents, searchable by tower or number.',
  },
  AVAILABLE_RESIDENTS: {
    summary: 'List free residents',
    description: 'Users with the resident role and no apartment.',
  },
  CREATE: { summary: 'Create an apartment', description: 'Creates an apartment.' },
  UPDATE: { summary: 'Update an apartment', description: 'Replaces the data of an apartment.' },
  REMOVE: { summary: 'Delete an apartment', description: 'Soft-deletes an apartment without residents.' },
  ASSIGN: { summary: 'Assign a resident', description: 'Links a user with the resident role to the apartment.' },
  UNASSIGN: { summary: 'Remove a resident', description: 'Removes the link between a user and the apartment.' },
};
