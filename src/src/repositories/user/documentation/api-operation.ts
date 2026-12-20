export const API_OPERATION = {
  UPDATE_USER: {
    summary: 'Update a user',
    description:
      "This endpoint updates the authenticated user's own name, nickname and email (the account comes from the token). It never changes the password: use authentication/change-password for that.",
  },
  ME: {
    summary: 'Get my profile',
    description:
      "This endpoint returns the authenticated user's own profile (name, nickname, email, status and role). The account comes from the token; no permission is needed.",
  },
  LIST_USERS: {
    summary: 'List every user',
    description: "This endpoint returns every user in the system, including each one's assigned role key.",
  },
  FIND_ONE: {
    summary: 'Find one user',
    description: 'This endpoint returns the user that matches the id sent in the path.',
  },
  ADMIN_UPDATE: {
    summary: "Admin-update another user's basic info",
    description:
      "This endpoint updates another user's name/nickName/email/isState. It never touches the password or the role/permission assignment (see core/permissions-administration for that).",
  },
};
