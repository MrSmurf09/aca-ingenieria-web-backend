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
const JWT_PATTERN = /eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g;
const BEARER_PATTERN = /\bBearer\s+[\w.~+/=-]+/gi;
// `password=hunter2`, `"refreshToken": "abc"`, `code: 123456`. Two steps keep it linear and keep a plain word before a secret
// from hiding it (in `Error: refreshToken=abc` the key `Error` is not a secret, and `refreshToken` is still found): the first
// pattern finds every key (at most 256 characters; the quotes around it need not match, a cut text may keep only one) followed by `:` or `=`; only for a secret key is its value read, with the
// second one. A quoted value understands escapes, and a quote that is never closed masks up to the end of the line, so a cut
// or malformed text cannot hide the rest of a value.
const KEY_PATTERN = /(?<![\w-])["']?([\w-]{1,256})["']?(\s*[:=]\s*)/g;
const VALUE_PATTERN =
  /(?:Bearer\s+)?(?:"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|'(?:\\.|[^'\\\n])*(?:'|(?=\n)|$)|[^\s,;&})\]]+)/y;

// The key stays, the value goes; a quoted value keeps its quotes so the text still reads as what it was.
const maskKeyValues = (text: string): string => {
  let masked = '';
  let copied = 0;
  for (const found of text.matchAll(KEY_PATTERN)) {
    const [whole, key] = found;
    const valueStart = found.index + whole.length;
    if (found.index < copied || !key || !isSensitiveKey(key)) continue;
    VALUE_PATTERN.lastIndex = valueStart;
    const value = VALUE_PATTERN.exec(text)?.[0];
    if (!value) continue;
    const opening = value.startsWith('"') || value.startsWith("'") ? value[0] : '';
    const closing = opening && value.length > 1 && value.endsWith(opening) ? opening : '';
    masked += `${text.slice(copied, valueStart)}${opening}${MASK}${closing}`;
    copied = valueStart + value.length;
  }
  return masked + text.slice(copied);
};

export const redactText = (text: string): string => {
  // The patterns run on a bounded text: a message or a stack is never legitimately longer than this.
  const bounded = text.length > MAX_STRING_LENGTH ? `${text.slice(0, MAX_STRING_LENGTH)}[TRUNCATED]` : text;
  return maskKeyValues(bounded).replace(JWT_PATTERN, MASK).replace(BEARER_PATTERN, `Bearer ${MASK}`);
};

export const redact = (value: unknown, depth = 0): unknown => {
  // A string is free text too (a message that quotes the request): its secrets are masked, and it is truncated.
  if (typeof value === 'string') return redactText(value);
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
