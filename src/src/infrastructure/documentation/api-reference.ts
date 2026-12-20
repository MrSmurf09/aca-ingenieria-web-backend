// libraries
import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';

const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete', 'options', 'head'] as const;

// An operation without its own `security` would inherit the global requirement. Public routes (login,
// probes...) declare `security: []` so Scalar does not show them as protected.
function markPublicOperations(document: OpenAPIObject): void {
  for (const pathItem of Object.values(document.paths)) {
    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (operation && !operation.security) operation.security = [];
    }
  }
}

// The OpenAPI document of the running application (what Scalar renders and `docs/openapi.json` snapshots).
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('API Documentation Base Nest')
    .setDescription(
      'Documentation about POST, PUT, PATCH, DELETE, GET requests of the Nest JS base project developed for this project.'
    )
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        in: 'header',
        name: 'Authorization',
      },
      'access-token'
    )
    // Global token: the bearer scheme becomes a document-level requirement, so it is entered once in
    // Scalar's Authentication panel and applies to every operation that needs it.
    .addSecurityRequirements('access-token')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  markPublicOperations(document);
  return document;
}

// @nestjs/swagger only builds the OpenAPI document from the decorators; Scalar renders it.
export function apiReferenceInit(app: INestApplication): void {
  const document = buildOpenApiDocument(app);

  app.use(
    '/api/v1/documentation',
    apiReference({
      content: document,
      theme: 'kepler',
      // Code sample shown by default in each operation.
      defaultHttpClient: { targetKey: 'js', clientKey: 'axios' },
      pageTitle: 'Base Nest API | Docs',
      // Keeps the token in the browser between reloads.
      persistAuth: true,
      telemetry: false,
    })
  );
}
