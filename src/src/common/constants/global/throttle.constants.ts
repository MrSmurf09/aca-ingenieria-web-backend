// Request limits per window (milliseconds). Two throttlers apply to every route:
//   `default`: per client IP. Stops one IP from spraying many accounts.
//   `account`: per client IP + account identifier (email or credential-identifier). Stops guessing one account.
// DEFAULT follows the wiki reference (100 req/min); auth routes are stricter to slow down brute force.
export const THROTTLE_TTL_MS = 60_000;

export const THROTTLE_DEFAULT = {
  default: { limit: 100, ttl: THROTTLE_TTL_MS },
  account: { limit: 100, ttl: THROTTLE_TTL_MS },
};

export const THROTTLE = {
  // Credential and code guessing: login, verification code. The account limit must stay above the login lockout's
  // MAX_FAILED_ATTEMPTS, so a guessed account meets the lockout (and its wait) before this limit's own, shorter one.
  AUTH: {
    default: { limit: 20, ttl: THROTTLE_TTL_MS },
    account: { limit: 10, ttl: THROTTLE_TTL_MS },
  },
  // Other sensitive routes: email validation, refresh, password changes.
  SENSITIVE: {
    default: { limit: 30, ttl: THROTTLE_TTL_MS },
    account: { limit: 10, ttl: THROTTLE_TTL_MS },
  },
} as const;
