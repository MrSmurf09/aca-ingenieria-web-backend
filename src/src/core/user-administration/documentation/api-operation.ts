export const API_OPERATION = {
  CREATE_USER: {
    summary: 'Create a new user',
    description:
      'Creates an account with a role and sends the welcome email with a single-use activation link (valid for 48 hours) where the person chooses their password. No password is returned, emailed or logged. If the email does not arrive, use the resend and temporary-password routes. Requires the USERS_ADMINISTRATION.CREATE permission.',
  },
  RESEND_ACTIVATION: {
    summary: 'Send a new activation link',
    description:
      'Sends the welcome email again with a new link; the previous link stops working. Only for accounts that have not been activated yet (409 otherwise), and with the same permission rule as the temporary password (403).',
  },
  TEMPORARY_PASSWORD: {
    summary: 'Generate a temporary password',
    description:
      'Backup for when the email does not arrive. Sets a server-generated password that is returned once (never cached, logged or stored), cancels the pending activation link and ends the account sessions. The person must replace it at the first login. Only for accounts that have not been activated yet (409 otherwise): it cannot be used to take over an active account. The caller must also hold every permission the account has, unless they hold PERMISSIONS_ADMINISTRATION.MANAGE (403 otherwise).',
  },
  REMOVE_USER: {
    summary: 'Delete a user',
    description:
      'Soft-deletes a user, revokes their sessions and invalidates their permissions. It refuses to delete your own account or the last active administrator.',
  },
};
