// libraries
import { createHash } from 'crypto';

// constant
import * as CONSTANTS_GLOBAL_HEADERS from '../constants/global/headers.json';

interface TrackedRequest {
  ip?: string;
  body?: { email?: unknown; challengeToken?: unknown };
  headers?: Record<string, string | string[] | undefined>;
}

/**
 * Key of the `account` throttler: client IP plus a hash of the account being targeted (the `email` or the second-factor
 * `challengeToken` in the body, or the `credential-identifier` header). The identifier is hashed so it never appears in storage or logs.
 * Routes without an account identifier fall back to the IP alone.
 */
export function accountTracker(req: TrackedRequest): string {
  const ip = req.ip ?? 'unknown';
  const header = req.headers?.[CONSTANTS_GLOBAL_HEADERS.credentialIdentifier];
  const account = [req.body?.email, req.body?.challengeToken, header].find(
    (value): value is string => typeof value === 'string'
  );
  if (!account) return ip;
  return `${ip}:${createHash('sha256').update(account.trim().toLowerCase()).digest('hex').slice(0, 16)}`;
}
