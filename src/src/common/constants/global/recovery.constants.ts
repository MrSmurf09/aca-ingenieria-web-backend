// Redis key prefix of the password recovery tickets: the SHA-256 of the ticket follows, never the ticket itself.
export const RECOVERY_TICKET_PREFIX = 'recovery:ticket:';

// Random bytes of a ticket (32 bytes -> 43 base64url characters).
export const RECOVERY_TICKET_BYTES = 32;

// Wrong codes a ticket tolerates before it dies. A new ticket needs a new request to validate-email, which is throttled.
export const RECOVERY_TICKET_MAX_ATTEMPTS = 5;

// Code attempts one account tolerates per window across ALL its tickets: a new ticket must not reset the guessing budget.
// A right code clears it, so only a run of guesses uses it up. It also means anyone can spend the budget of an account for
// up to one hour: password recovery of that account pauses, while signing in with its password is not affected.
export const RECOVERY_USER_FAILURES_PREFIX = 'recovery:failures:';
export const RECOVERY_USER_MAX_FAILURES = 10;
export const RECOVERY_USER_FAILURES_WINDOW_SECONDS = 3600;
