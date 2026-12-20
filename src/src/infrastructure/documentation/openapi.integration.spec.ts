// libraries
import { readFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { INestApplication } from '@nestjs/common';

// testing
import { createTestApp } from '../../testing/create-test-app';
import { diffOpenApi } from '../../testing/openapi-diff';

// documentation
import { buildOpenApiDocument } from './api-reference';

// The snapshot lives at the repository root, next to the other docs; the frontend validates its handlers against it.
const SNAPSHOT = resolve(__dirname, '..', '..', '..', '..', 'docs', 'openapi.json');
const UPDATE_COMMAND = 'bun run openapi:update';

describe('OpenAPI contract (integration)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    ({ app } = await createTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it('matches docs/openapi.json (refresh it with `bun run openapi:update` when the change is intended)', () => {
    // Through JSON, so the comparison sees exactly what the file holds (no undefined, no class instances).
    const actual = JSON.parse(JSON.stringify(buildOpenApiDocument(app))) as unknown;

    if (process.env.OPENAPI_UPDATE === '1') {
      writeFileSync(SNAPSHOT, `${JSON.stringify(actual, null, 2)}\n`);
      return;
    }

    const expected = JSON.parse(readFileSync(SNAPSHOT, 'utf8')) as unknown;
    const differences = diffOpenApi(expected, actual);
    if (differences.length > 0) {
      throw new Error(
        `The API contract changed and docs/openapi.json was not updated. Differences (- snapshot, + current):\n` +
          `${differences.join('\n')}\n\nIf the change is intended, run \`${UPDATE_COMMAND}\` and commit docs/openapi.json.`
      );
    }
  });

  it('documents the three shapes of login and the new two-step routes', () => {
    const document = buildOpenApiDocument(app);

    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/authentication/mfa',
        '/api/v1/mfa/status',
        '/api/v1/mfa/setup',
        '/api/v1/mfa/confirm',
        '/api/v1/mfa/disable',
        '/api/v1/mfa/recovery-codes',
      ])
    );
    const login = JSON.stringify(document.paths['/api/v1/authentication/login'].post?.responses['201']);
    expect(login).toContain('oneOf');
    expect(login).toContain('MfaRequiredResponse');
  });
});
