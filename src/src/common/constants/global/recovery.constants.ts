// Redis key prefix of the password recovery tickets: the SHA-256 of the ticket follows, never the ticket itself.
export const RECOVERY_TICKET_PREFIX = 'recovery:ticket:';

// Random bytes of a ticket (32 bytes -> 43 base64url characters).
export const RECOVERY_TICKET_BYTES = 32;

// Wrong codes a ticket tolerates before it dies. A new ticket needs a new request to validate-email, which is throttled.
export const RECOVERY_TICKET_MAX_ATTEMPTS = 5;
