// libraries
import { NextFunction, Request, Response } from 'express';
import { NestExpressApplication } from '@nestjs/platform-express';

// Payload and timeout limits (API4), with the values of the wiki policy. Requests above the body limit answer 413.
export const BODY_LIMIT = '1mb';
export const REQUEST_TIMEOUT_MS = 10_000;
export const HEADERS_TIMEOUT_MS = 10_000;
export const KEEP_ALIVE_TIMEOUT_MS = 5_000;

// Scalar renders the documentation with its own scripts and styles, which a strict CSP would block.
const DOCUMENTATION_PATH = '/api/v1/documentation';

// CORS_ORIGINS is a comma-separated list. Empty or missing means no cross-origin browser can call the API.
export function parseCorsOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

// Security headers listed by the wiki (API8). The API only answers JSON, so its CSP forbids everything.
const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
} as const;
const API_CONTENT_SECURITY_POLICY = "default-src 'none'; frame-ancestors 'none'";

function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  if (!req.path.startsWith(DOCUMENTATION_PATH)) res.setHeader('Content-Security-Policy', API_CONTENT_SECURITY_POLICY);
  next();
}

// API8 (security misconfiguration) and API4 (resource consumption). Called from main.ts and from the test app,
// so the tests run against the same wiring as production.
export function applyHttpSecurity(app: NestExpressApplication, corsOrigins: string[]): void {
  // Do not tell which framework answers.
  app.disable('x-powered-by');
  app.use(securityHeaders);

  // exposedHeaders lets browser clients read the correlation id to report it with an error, and how long to wait
  // after a lockout or a rate limit.
  app.enableCors({ origin: corsOrigins, exposedHeaders: ['x-request-id', 'retry-after'] });

  app.useBodyParser('json', { limit: BODY_LIMIT });
  app.useBodyParser('urlencoded', { limit: BODY_LIMIT, extended: true });

  // The listen() call creates the server, so the timeouts are set on the one Nest already built.
  const server = app.getHttpServer();
  server.requestTimeout = REQUEST_TIMEOUT_MS;
  server.headersTimeout = HEADERS_TIMEOUT_MS;
  server.keepAliveTimeout = KEEP_ALIVE_TIMEOUT_MS;
}
