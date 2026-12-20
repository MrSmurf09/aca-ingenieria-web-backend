# ADR 0007: The MFA challenge is opaque and stored, secrets encrypted, not derived from SECRET_KEY

> 🇬🇧 **English** · [🇪🇸 Español](./0007-mfa-challenge-opaque-and-stored.es.md)

Status: accepted · Date: 2026-10-30

## Context

Two-step verification (TOTP) adds a step between the first factor (password or emailed code) and the session. Three choices are not visible in the code and each had a more obvious alternative: what the "challenge" between the two steps is, where the TOTP secret lives and under which key, and which routes must pass the gate.

`JwtStrategyService` accepts any token signed with `SECRET_KEY` that carries an `id`, so anything signed the same way could be presented as an access token. TOTP, unlike a password, needs the secret back, so it cannot be hashed. `verification-code` already ends in a full session, so gating only `login` would leave a way around the second factor.

## Decision

The challenge is an opaque random token (256 bits) kept in Redis under its SHA-256 for 300 seconds, with 5 attempts and a single use; it is never a JWT. The TOTP secret is encrypted with AES-256-GCM using its own key, `MFA_ENCRYPTION_KEY` (32 bytes, base64), stored as `v1:<iv>:<tag>:<data>`; the key is never derived from `SECRET_KEY`. Both `login` and `verification-code` go through the same gate, and the challenge remembers the first factor so the final session keeps its `amr`. Recovery codes are hashed with Argon2, like passwords, and each row also carries a lookup value (hex HMAC-SHA-256 of the normalized code, key derived with HKDF from `MFA_ENCRYPTION_KEY`, no new variable) so a check finds one row and costs at most one Argon2 verification instead of up to ten; a plain fast hash was rejected as the verifier because 50 bits are brute-forceable after a leak, which is why Argon2 stays.

## Consequences

The login fails closed if Redis is down (a challenge cannot be issued). Rotating `SECRET_KEY` logs everyone out but locks nobody out of the second factor; losing `MFA_ENCRYPTION_KEY` makes every enrolled secret unreadable, so it is backed up like any other key, and the `v1:` prefix lets a new key coexist with old rows. The same key (through HKDF) feeds the recovery code lookup column, so rotating it also invalidates the stored lookup values; no fallback exists because nothing was released with the older shape. A project that adds a login path (social login) must send it through the same gate. Turning `MFA_ENABLED` off downgrades enrolled accounts to the password alone. There is no administrator reset: a user who loses both device and recovery codes is locked out until a project adds one.

## Alternatives considered

A signed JWT as the challenge: stateless, but the JWT guard would accept it as an access token. A key derived from `SECRET_KEY` (HKDF): no extra variable, but rotating the JWT secret would lock every enrolled user out. Hashing the TOTP secret: impossible, the server must compute the code. Gating only `login`: leaves the emailed code as a one-factor way in.

## Where to look

- `core/mfa/` (challenge, flow, controller) and `core/authentication/authentication.service.ts` (`challengeIfEnrolled`, `verifyMfa`)
- `common/service/secret-cipher.service.ts`, `common/service/totp.service.ts`
- `repositories/user-mfa/`, `repositories/user-identity/`
- `docs/architecture.md`, "Identities and two-step verification"
