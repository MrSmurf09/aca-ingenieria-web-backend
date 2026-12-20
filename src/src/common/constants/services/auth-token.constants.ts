// Access token policy (wiki API2): fixed algorithm and a lifetime of at most 15 minutes.
export const JWT_ALGORITHM = 'HS256' as const;
export const JWT_ALGORITHMS = [JWT_ALGORITHM];

export const ACCESS_TOKEN_MAX_SECONDS = 15 * 60;
export const ACCESS_TOKEN_DEFAULT_SECONDS = ACCESS_TOKEN_MAX_SECONDS;

// A short key makes HS256 brute-forceable offline: the app refuses to start with less than this.
export const SECRET_KEY_MIN_LENGTH = 32;

// How the user proved their identity: `pwd` (password login) or `otp` (verification code).
// `refresh` marks tokens obtained by rotating a refresh token (they cannot be used to recover a password).
export type AuthMethod = 'pwd' | 'otp' | 'refresh';

// `recover-password` only accepts a session proven by a verification code this recently.
export const RECOVERY_MAX_AGE_SECONDS = 5 * 60;
