// Redis key of one user's cached permissions: `permissions:user:<id>`.
export const PERMISSIONS_CACHE_KEY_PREFIX = 'permissions:user:';

// How long an entry lives (seconds). Overridable with PERMISSIONS_CACHE_TTL_SECONDS. Writes invalidate it earlier;
// the TTL is the bound for the one case invalidation cannot cover (Redis unreachable while an admin writes).
export const PERMISSIONS_CACHE_TTL_DEFAULT_SECONDS = 300;
export const PERMISSIONS_CACHE_TTL_MAX_SECONDS = 86_400;

// A Redis failure is logged at most once per this window, so an outage does not flood the log on every request.
export const PERMISSIONS_CACHE_LOG_INTERVAL_MS = 60_000;

// Keys read per SCAN step when a role's entries are invalidated.
export const PERMISSIONS_CACHE_SCAN_COUNT = 100;
