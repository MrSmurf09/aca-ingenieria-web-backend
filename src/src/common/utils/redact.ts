const MASK = '[REDACTED]';
const MAX_DEPTH = 6;
const MAX_STRING_LENGTH = 10_000;

// Any key containing one of these fragments is masked; `code` must match exactly (SMS / verification codes).
const SENSITIVE_FRAGMENTS = [
  'password',
  'token',
  'authorization',
  'secret',
  'cookie',
  'credential',
  'recovery',
  'otpauth',
];
const SENSITIVE_EXACT = ['code'];

const isSensitiveKey = (key: string): boolean => {
  const normalized = key.toLowerCase();
  return SENSITIVE_EXACT.includes(normalized) || SENSITIVE_FRAGMENTS.some((fragment) => normalized.includes(fragment));
};

// Free text (an error message, a stack) can quote part of the request: a JSON that fails to parse is echoed back with the
// text around the failure. These patterns mask what looks like a secret in text that is not structured data.
const SECRET_FRAGMENTS = SENSITIVE_FRAGMENTS.join('|');
const JWT_PATTERN = /eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g;
const BEARER_PATTERN = /\bBearer\s+[\w.~+/=-]+/gi;
// `password=hunter2`, `"refreshToken": "abc"`, `code: 123456`: the key (any case, quoted or not) and the value after it.
const KEY_VALUE_PATTERN = new RegExp(
  `((?<![\\w-])["']?(?:[\\w-]*(?:${SECRET_FRAGMENTS})[\\w-]*|${SENSITIVE_EXACT.join('|')})["']?\\s*[:=]\\s*)((?:Bearer\\s+)?(?:"[^"]*"|'[^']*'|[^\\s,;&})\\]]+))`,
  'gi'
);

// The key stays, the value goes; a quoted value keeps its quotes so the text still reads as what it was.
const maskValue = (_match: string, key: string, value: string): string => {
  const quote = value.startsWith('"') || value.startsWith("'") ? value[0] : '';
  return `${key}${quote}${MASK}${quote}`;
};

export const redactText = (text: string): string =>
  text.replace(KEY_VALUE_PATTERN, maskValue).replace(JWT_PATTERN, MASK).replace(BEARER_PATTERN, `Bearer ${MASK}`);

export const redact = (value: unknown, depth = 0): unknown => {
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH ? `${value.slice(0, MAX_STRING_LENGTH)}[TRUNCATED]` : value;
  }
  if (value === null || typeof value !== 'object') return value;
  if (depth >= MAX_DEPTH) return '[MAX_DEPTH]';
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, isSensitiveKey(key) ? MASK : redact(item, depth + 1)])
  );
};

// Serializes a redacted value for a text column; never throws (circular references, BigInt, ...).
export const redactToJson = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  try {
    const json = JSON.stringify(redact(value));
    return json.length > MAX_STRING_LENGTH ? `${json.slice(0, MAX_STRING_LENGTH)}[TRUNCATED]` : json;
  } catch {
    return '[UNSERIALIZABLE]';
  }
};

// Masks the value of sensitive query parameters (?token=..., ?code=...) before a URL is logged or stored.
export const redactUrl = (url: string): string => {
  const queryStart = url.indexOf('?');
  if (queryStart === -1) return url;

  const query = url
    .slice(queryStart + 1)
    .split('&')
    .map((pair) => {
      const separator = pair.indexOf('=');
      if (separator === -1) return pair;
      const rawKey = pair.slice(0, separator);
      let key = rawKey;
      try {
        key = decodeURIComponent(rawKey);
      } catch {
        // Malformed escape: keep the raw key for the check.
      }
      return isSensitiveKey(key) ? `${rawKey}=${MASK}` : pair;
    })
    .join('&');

  return `${url.slice(0, queryStart)}?${query}`;
};

// Keeps the first characters of an email so an actor is identifiable without exposing it: jo***@example.com
export const maskEmail = (email: unknown): string | null => {
  if (typeof email !== 'string' || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
};
