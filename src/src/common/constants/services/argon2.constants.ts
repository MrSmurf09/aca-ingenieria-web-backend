import * as argon2 from 'argon2';

// argon2id with explicit parameters (OWASP minimum is m=19 MiB, t=2, p=1; this is stronger).
// Raising any value makes old hashes report `needsRehash`, so they are upgraded on the next successful login.
export const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;
