export const API_OPERATION = {
  WORKSPACE_TREE: {
    summary: 'Get the workspace tree with its grantable permissions',
    description:
      'This endpoint returns the full workspace menu tree, each node annotated with the permissions (workspace/action combinations) that can be granted on it — the data the admin UI needs to render the permission-matrix checkbox tree.',
  },
  GET_USER_PERMISSIONS: {
    summary: "Get a user's role and permission overrides",
    description:
      'This endpoint returns the role assigned to the user (if any), their individual overrides, and the resulting effective permission set.',
  },
  ASSIGN_USER_PERMISSIONS: {
    summary: "Replace a user's role and permission overrides",
    description:
      "This endpoint sets the user's role and replaces their full set of permission overrides with the one sent in the request body.",
  },
};
