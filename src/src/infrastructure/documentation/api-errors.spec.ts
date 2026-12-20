// libraries
import { Test } from '@nestjs/testing';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';

// controllers
import { AuthenticationController } from '../../core/authentication/authentication.controller';
import { UserController } from '../../repositories/user/user.controller';
import { UserAdministrationController } from '../../core/user-administration/user-administration.controller';
import { HealthController } from '../../core/health/health.controller';

// services
import { AuthenticationService } from '../../core/authentication/authentication.service';
import { UserService } from '../../repositories/user/user.service';
import { UserAdministrationService } from '../../core/user-administration/user-administration.service';
import { HealthService } from '../../core/health/health.service';

// guards
import { PermissionsGuard } from '../../core/permissions-resolver/permissions.guard';

interface ResponseDoc {
  description: string;
  content: {
    'application/json': { schema: { $ref: string }; examples?: Record<string, { value: Record<string, unknown> }> };
  };
}

// idempotency
import { IDEMPOTENCY_STORE } from '../../common/idempotency/idempotency.store';

describe('error responses in the OpenAPI document', () => {
  let document: OpenAPIObject;

  beforeAll(async () => {
    // UserController's admin endpoints use @RequirePermission, whose guard needs
    // PermissionsResolverService (DB-backed) — out of scope for a Swagger-document-only test.
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthenticationController, UserController, UserAdministrationController, HealthController],
      providers: [
        { provide: AuthenticationService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: UserAdministrationService, useValue: {} },
        { provide: HealthService, useValue: {} },
        // Behind @Idempotent(): only the document is built here, the store is never called.
        { provide: IDEMPOTENCY_STORE, useValue: {} },
      ],
    })
      .overrideGuard(PermissionsGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    await app.close();
  });

  const responses = (path: string, method: 'get' | 'post' | 'put') => {
    const entry = Object.entries(document.paths).find(([route]) => route.endsWith(path));
    return (entry?.[1][method]?.responses ?? {}) as Record<string, ResponseDoc>;
  };

  it('describes the error body once and references it', () => {
    expect(document.components?.schemas).toHaveProperty('ApiErrorResponseDto');
    expect(responses('/login', 'post')['400'].content['application/json'].schema.$ref).toBe(
      '#/components/schemas/ApiErrorResponseDto'
    );
  });

  it('lists the codes of an endpoint with one example per language', () => {
    const conflict = responses('/create-user', 'post')['409'];

    expect(conflict.description).toContain('USER-001');
    expect(conflict.description).toContain('USER-002');
    const examples = conflict.content['application/json'].examples ?? {};
    expect(Object.keys(examples)).toEqual(
      expect.arrayContaining(['USER-001 (en)', 'USER-001 (es)', 'USER-002 (en)', 'USER-002 (es)'])
    );
    expect(examples['USER-001 (es)'].value).toMatchObject({ statusCode: 409, errorCode: 'USER-001' });
  });

  it('documents the lockout and the failed lockout update on login', () => {
    const login = responses('/login', 'post');

    expect(login['429'].description).toContain('GLOBAL-003');
    expect(login['500'].description).toContain('USER-003');
  });

  it('gives the generic statuses their own example instead of one taken from the schema', () => {
    const create = responses('/create-user', 'post');

    expect(create['500'].content['application/json'].examples?.['Unexpected error'].value).toMatchObject({
      statusCode: 500,
      message: 'Internal server error',
    });
    expect(create['400'].content['application/json'].examples?.Validation.value).toMatchObject({ statusCode: 400 });
  });

  it('documents the rate limit on every operation, even without declared codes', () => {
    const health = responses('/health', 'get');

    expect(health['429'].description).toContain('GLOBAL-003');
    expect(health['400']).toBeDefined();
    expect(health['500']).toBeDefined();
  });
});
