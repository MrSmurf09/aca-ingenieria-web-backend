// Row of `system_constants` that holds the switch: `status = true` closes the API, `value` is the Retry-After in seconds.
export const MAINTENANCE_KEY = 'MAINTENANCE_MODE';

// Environment variable with the secret that lets the team through while the API is closed (empty = no bypass).
export const MAINTENANCE_BYPASS_SECRET_KEY = 'MAINTENANCE_BYPASS_SECRET';
export const MAINTENANCE_BYPASS_SECRET_MIN_LENGTH = 32;

// Metadata key set by @SkipMaintenance() on routes that must keep answering (e.g. the orchestrator probes).
export const SKIP_MAINTENANCE_KEY = 'skipMaintenance';

// How long each instance trusts the last read of the switch: a change in the database is seen within this time.
export const MAINTENANCE_CACHE_TTL_MS = 10_000;

// Retry-After when the row has no valid `value`; valid values are whole seconds up to one day.
export const MAINTENANCE_DEFAULT_RETRY_SECONDS = 300;
export const MAINTENANCE_MAX_RETRY_SECONDS = 86_400;
