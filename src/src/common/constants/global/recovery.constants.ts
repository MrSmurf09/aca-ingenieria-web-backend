// Redis key prefix of the password recovery tickets: the SHA-256 of the ticket follows, never the ticket itself.
export const RECOVERY_TICKET_PREFIX = 'recovery:ticket:';

// Random bytes of a ticket (32 bytes -> 43 base64url characters).
export const RECOVERY_TICKET_BYTES = 32;

// Wrong codes a ticket tolerates before it dies. A new ticket needs a new request to validate-email, which is throttled.
export const RECOVERY_TICKET_MAX_ATTEMPTS = 5;

// Wrong codes one account tolerates per window across ALL its tickets: a new ticket must not reset the guessing budget.
export const RECOVERY_USER_FAILURES_PREFIX = 'recovery:failures:';
export const RECOVERY_USER_MAX_FAILURES = 10;
export const RECOVERY_USER_FAILURES_WINDOW_SECONDS = 3600;
