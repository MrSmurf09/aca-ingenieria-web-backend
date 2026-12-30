// The activation link an administrator's invitation carries (core/account-activation).
export const ACTIVATION_TOKEN_BYTES = 32;
export const ACTIVATION_TTL_HOURS = 48;
export const ACTIVATION_TTL_SECONDS = ACTIVATION_TTL_HOURS * 3600;
// Redis keys: only the SHA-256 of the token is stored; the second key points a user to their one live token.
export const ACTIVATION_TOKEN_PREFIX = 'activation:token:';
export const ACTIVATION_USER_PREFIX = 'activation:user:';
// The server enforces what the form already asks for.
export const ACTIVATION_PASSWORD_MIN_LENGTH = 10;
export const ACTIVATION_PASSWORD_MAX_LENGTH = 128;
export const APP_PUBLIC_URL_ENV = 'APP_PUBLIC_URL';
export const APP_PUBLIC_URL_FALLBACK = 'http://localhost:8080';
