export const API_OPERATION = {
  GET_ALL: {
    summary: 'List every action',
    description: 'This endpoint returns every action in the catalog, active or not.',
  },
  CREATE: {
    summary: 'Create an action',
    description: 'This endpoint creates a new action catalog entry with the data sent in the request body.',
  },
  UPDATE: {
    summary: 'Update an action',
    description: 'This endpoint updates an existing action. The id is sent in the path.',
  },
  REMOVE: {
    summary: 'Deactivate an action',
    description:
      'This endpoint soft-deletes (isActive = false) the action that matches the id sent in the path. It is never hard-deleted because `permission` rows reference it.',
  },
};
