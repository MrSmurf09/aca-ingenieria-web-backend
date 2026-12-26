export const API_OPERATION = {
  VALIDATE_EMAIL: {
    summary: 'Start password recovery',
    description:
      'Emails a verification code when the address belongs to an active account and always answers an opaque ticket to send as the credential-identifier header of verification-code. The answer is the same for an unknown address, so it never reveals whether an account exists.',
  },
  VERIFICATION_CODE: {
    summary: 'Send verification code',
    description:
      "This endpoint sends a verification code to the user's email or phone number for authentication purposes.",
  },
  LOGIN: {
    summary: 'User login',
    description:
      'This endpoint allows users to log in by providing valid credentials. It answers the session, or false for wrong credentials, or { mfaRequired: true, challengeToken, expiresInSeconds } when the account has two-step verification on (then no session exists until POST /authentication/mfa).',
  },
  MFA: {
    summary: 'Complete a login with two-step verification',
    description:
      'Second step of a login when two-step verification is on for the account. Send the challenge token that login or verification-code answered and a code (authenticator app or recovery code). A valid code answers the same session as login; a wrong code answers false and counts toward the lockout; an unknown, expired or used challenge answers 401.',
  },
  CHANGE_PASSWORD: {
    summary: 'Change user password',
    description: 'This endpoint allows authenticated users to change their password.',
  },
  RECOVER_PASSWORD: {
    summary: 'Recover password',
    description:
      'This endpoint sets a new password. It requires the access token returned by the verification code (issued less than 5 minutes ago); the account is the one in the token.',
  },
  REFRESH: {
    summary: 'Refresh the session',
    description:
      'This endpoint exchanges a refresh token for a new access token and a new refresh token. Each refresh token works once: reusing an old one revokes the whole session chain.',
  },
  LOGOUT: {
    summary: 'Log out',
    description: 'This endpoint revokes the refresh token chain of the session.',
  },
  VALIDATE_SESSION: {
    summary: 'Validate the current access token',
    description:
      "This endpoint reports whether the caller's access token is still valid (not expired, not for a disabled user). It does no work beyond the JWT guard itself; a 401 means the frontend should clear local session state and redirect to login.",
  },
};
