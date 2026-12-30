export const API_OPERATION = {
  ACTIVATE: {
    summary: 'Activate an account with the link from the welcome email',
    description:
      'Public. The person chooses their password with the single-use token of the invitation link (body `token`) and the password in the `credential-auth` header (base64, 10 to 128 characters). Any problem with the token — unknown, expired, used or revoked — answers the same error, so nothing can be learned from it. The answer is `{ email }`, the address of the account, so the page can sign the person in with the password just chosen; the person is not asked to change it.',
  },
};
