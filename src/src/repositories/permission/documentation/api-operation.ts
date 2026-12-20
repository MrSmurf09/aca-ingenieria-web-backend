export const API_OPERATION = {
  GET_ALL: {
    summary: 'List every permission',
    description:
      'This endpoint returns every workspace/action combination in the catalog, with the workspace and action nested, matching the optional filters sent in the query.',
  },
  CREATE: {
    summary: 'Create a permission',
    description:
      'This endpoint creates a new permission (a grantable workspace/action combination) with the data sent in the request body.',
  },
  REMOVE: {
    summary: 'Deactivate a permission',
    description: 'This endpoint soft-deletes (isActive = false) the permission that matches the id sent in the path.',
  },
};
