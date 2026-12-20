// libraries
import { INestApplication, VersioningType } from '@nestjs/common';

// Routes are /<API_PREFIX>/v<version>/<controller path>. The version is Nest's URI versioning, not part of the prefix, so
// a controller can opt into another one with `@Controller({ path: 'user', version: '2' })` and be served at /api/v2/user.
export const API_PREFIX = 'api';
// A controller that declares no version is this one: every existing route stays at /api/v1.
export const DEFAULT_API_VERSION = '1';

// Shared by main.ts and the test app, so both serve the same URLs.
export function applyApiVersioning(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: DEFAULT_API_VERSION });
}
