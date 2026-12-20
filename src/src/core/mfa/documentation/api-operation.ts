export const API_OPERATION = {
  STATUS: {
    summary: 'Two-step verification status',
    description:
      'Whether two-step verification is active for the authenticated account and how many recovery codes are left. Answers 404 while the feature is switched off (MFA_ENABLED).',
  },
  SETUP: {
    summary: 'Start the two-step verification setup',
    description:
      'Needs the current password (credential-auth header), checked before anything else: a wrong one answers 400 and counts toward the login lockout. Creates a new secret (replacing a setup that was never confirmed) and answers it once, with the otpauth URI for the QR code. The setup does not gate the login until it is confirmed. 409 when the account is already enrolled.',
  },
  CONFIRM: {
    summary: 'Confirm the two-step verification setup',
    description:
      'Activates the setup with a code from the authenticator app and answers the ten recovery codes once. They are never readable again.',
  },
  DISABLE: {
    summary: 'Disable two-step verification',
    description:
      'Needs the current password (credential-auth header) and a code (authenticator or recovery). Removes the secret and the recovery codes and revokes every refresh token of the account.',
  },
  RECOVERY_CODES: {
    summary: 'Regenerate the recovery codes',
    description:
      'Needs the current password (credential-auth header) and a code. The new set replaces the old one, whose codes stop working, and is answered once.',
  },
};
