export const API_OPERATION = {
  GET_TREE: {
    summary: 'Get the active workspace menu tree',
    description:
      'This endpoint returns every active workspace nested by parentId, sorted by group and sortOrder — the shape the frontend uses to render the nav menu.',
  },
  GET_ALL: {
    summary: 'List every workspace, inactive ones included',
    description:
      'This endpoint returns every workspace as a flat list, including the deactivated ones, sorted by group and sortOrder — the catalog administration screen uses it to show and reactivate them.',
  },
  CREATE: {
    summary: 'Create a workspace',
    description: 'This endpoint creates a new workspace (menu/resource node) with the data sent in the request body.',
  },
  UPDATE: {
    summary: 'Update a workspace',
    description: 'This endpoint updates an existing workspace. The id is sent in the path.',
  },
  REMOVE: {
    summary: 'Deactivate a workspace',
    description:
      'This endpoint soft-deletes (isActive = false) the workspace that matches the id sent in the path. It is never hard-deleted because `permission` rows and child workspaces reference it, and it is refused while the workspace has active children.',
  },
};
