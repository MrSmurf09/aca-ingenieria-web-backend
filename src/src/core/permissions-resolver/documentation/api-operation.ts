export const API_OPERATION = {
  ME: {
    summary: "Get the caller's own effective permission keys",
    description:
      'Returns the effective permission keys (`<workspaceKey>.<actionKey>`, role permissions plus grant/revoke overrides) for the authenticated caller. Any authenticated user may call this for themselves; it never accepts a target user id. Intended for the frontend to filter the workspace tree (`GET /workspace/get-tree`) into the nav menu it is actually allowed to see.',
  },
};
