// Nightly purge of data that only matters while it is valid (core/cleanup). Server time zone: `TZ`.
export const CLEANUP_CRON = '0 3 * * *';

// How long an expired or revoked refresh token / an expired code is kept before the purge deletes it.
export const REFRESH_TOKEN_RETENTION_DAYS = 7;
export const CODE_RETENTION_DAYS = 1;
// How long a soft-deleted file stays (object and row) before the purge removes it for good.
export const FILE_RETENTION_DAYS = 30;

export const DAY_IN_MS = 24 * 60 * 60 * 1000;

// PostgreSQL advisory lock key: with several replicas only the one that gets it runs the purge.
export const CLEANUP_LOCK_KEY = 726_014_301;
