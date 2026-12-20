# Recipe: social login (Google, Apple)

> 🇬🇧 **English** · [🇪🇸 Español](./social-login.es.md)

The template ships the extension points only: the `user_identity` table and the two-step gate. No OAuth provider is wired, and no OAuth dependency is installed. This is how a project adds one without reworking the base.

## What the template already gives you

- `user_identity` (`repositories/user-identity/`): `provider`, `providerUserId`, `userId`, `lastLoginAt`, unique per `(provider, providerUserId)` and per `(userId, provider)`. Add the provider key (`GOOGLE`, `APPLE`) to `common/constants/global/identity-providers.json`.
- `AuthenticationService.challengeIfEnrolled` / `buildSession`: the single gate every first factor goes through (see [ADR 0007](./adr/0007-mfa-challenge-opaque-and-stored.md)).

## Steps

1. **Contract.** Define an `IdentityProvider { key; authenticate(input): Promise<{ providerUserId; email? }> }` interface in `core/authentication/providers/` and register the implementations under an `IDENTITY_PROVIDERS` injection token (an empty array until a project adds one).
2. **Route.** One `POST /authentication/<provider>` that receives the ID token (or the authorization code with its PKCE verifier) from the frontend. Give it `@Throttle(THROTTLE.AUTH)` and an `@Audit` label. Do not accept a `redirect_uri` from the client; keep the allowed ones in configuration.
3. **Verify the token yourself**, with the provider's published keys (JWKS, cached): signature, `iss` (exact value), `aud` (your client id), `exp`, and `nonce` when you sent one. Reject anything else with the same generic answer as a wrong password.
4. **Link by `(provider, sub)`, never by email alone.** Look the identity up by `(provider, providerUserId = sub)`. An unknown identity may be linked to an existing account only after the user proved that account (for example, by being signed in with it, or by the emailed code); linking on a matching email alone lets an attacker who controls an address at the provider take over the account. For a brand-new user, create the account and its identity in one transaction.
5. **Continue through the gate.** Do not call `buildSession` directly: call the same method `login` uses, so an account with two-step verification on gets the `mfaRequired` challenge. A session minted from the provider alone would bypass the second factor.
6. **Housekeeping.** Update `lastLoginAt`, add integration tests (a forged token, a wrong `aud`, an expired token, the link rules, the MFA gate) and a migration only if you need more columns.

## What stays out of the template

Client secrets and the provider's console setup are per project and live in environment variables, never in the repository.
