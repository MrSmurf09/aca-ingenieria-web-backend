export const API_OPERATION = {
  GET_ALL: {
    summary: 'List every role',
    description: 'This endpoint returns every role in the catalog with the IDs of its assigned permissions.',
  },
  CREATE: {
    summary: 'Create a role',
    description: 'This endpoint creates a new role with the data sent in the request body.',
  },
  UPDATE: {
    summary: 'Update a role',
    description: "This endpoint updates an existing role's label/isActive. The id is sent in the path.",
  },
  ASSIGN_PERMISSIONS: {
    summary: "Replace a role's permission set",
    description:
      'This endpoint replaces the full set of permissions assigned to the role with the one sent in the request body.',
  },
};
