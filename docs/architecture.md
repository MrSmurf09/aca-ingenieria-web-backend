# Architecture

> 🇬🇧 **English** · [🇪🇸 Español](./architecture.es.md)

This document describes how `base-nestjs-ts` is organized and how to extend it. The code lives in `src/src`. The project follows a layered, modular architecture inspired by Clean Architecture.

## Why a layered architecture

- **Separation of concerns**: each layer has one job (HTTP, business logic, persistence).
- **Scalability**: new features are new modules and do not touch the existing ones.
- **Maintainability**: small, focused files are easier to read, test and review.
- **Reuse**: shared pieces live in `common/` and are written once.

## Project structure

```text
src/src/
├── app.module.ts            # Root module: registers every feature module
├── main.ts                  # Bootstrap: /api/v1 prefix and versioning, validation, API reference, session, logging
├── repositories/            # One folder per entity; it owns its controller and service
│   ├── user/
│   │   ├── constants/       # <name>.endpoints.json (routes) and <name>.errors.json
│   │   ├── documentation/   # api-operation.ts (Swagger summaries), api-errors.ts (errors per endpoint)
│   │   ├── dto/             # user.entity.dto.ts and user.controller.dto.ts
│   │   ├── entities/        # user.entity.ts
│   │   ├── repositories/    # user.repository.ts
│   │   ├── user.controller.ts
│   │   ├── user.service.ts
│   │   └── user.module.ts   # Exports only UserService
│   └── code-sms/
├── core/                    # Use cases that combine several entities
│   ├── authentication/      # Uses UserService and CodeSmsService, never their repositories
│   └── health/              # /health (liveness) and /ready (readiness) probes
├── common/                  # Shared code. CommonModule is @Global
│   ├── entities/            # BaseEntity (id, createdAt, updatedAt, deletedAt)
│   ├── repositories/        # BaseRepository
│   ├── service/             # Argon, Base64, JWT, Nodemailer, Environment
│   ├── strategies/          # JWT strategy
│   └── dto/, constants/
└── infrastructure/          # Third-party connections and technical concerns
    ├── database/            # data-source.ts, migrations/ and seeds/
    ├── documentation/       # OpenAPI document, Scalar reference, decorators and login middleware
    └── winston/             # Logger (Winston) with per-request context
```

## Layer rules

`Controller -> Service -> Repository`

- **Controller**: HTTP only (DTOs, guards, Swagger). It never touches a repository.
- **Service**: business logic. It is the only consumer of its entity's repository. Other modules use the **service** of an entity (through `exports`), never its repository.
- **Repository**: extends `BaseRepository<Entity, EntityDto>`.
- **Module**: provides its service and repository and exports **only the service**.
- **Dependency direction**: `core -> repositories -> common`, always one way. If a cycle appears, extract the shared logic to a third module before reaching for `forwardRef`.
- **Cross-cutting services** (hashing, JWT, email, environment) are added to `CommonModule`, which is global, instead of being redeclared in every module.
- **Side effects** (for example the welcome email) are called directly from the service inside a `try/catch`. There are no events and no CQRS. If several decoupled effects or queues become necessary, add `@nestjs/event-emitter`.
- **Emails**: each email is a React Email component in `common/emails/` (shared `MailLayout`), rendered to HTML by `NodemailerService.getHtmlTemplate` (async) and sent with nodemailer. Texts come from `mail-templates.json`; the look from `common/emails/mail-styles.ts` as inline styles (the only place the project allows them, because mail clients drop `<style>` blocks). Adding one: see the `new-email-template` skill.

## BaseRepository

`BaseRepository<T, C>` receives only the entity (`T`) and its main DTO (`C`). Every method accepts an optional `queryRunner` so the same call can join a transaction.

| Method                                        | Purpose                                           |
| --------------------------------------------- | ------------------------------------------------- |
| `find(queryRunner?)`                          | Query builder for custom queries                  |
| `findById(where, queryRunner?)`               | One row or `null`                                 |
| `findAll(where, queryRunner?)`                | All matching rows                                 |
| `findPage(options, queryRunner?)`             | One page and the total (`[items, total]`)         |
| `softDelete` / `restore(where, queryRunner?)` | Mark rows as deleted / bring them back            |
| `create(data, queryRunner?)`                  | Insert one row                                    |
| `createList(data[], queryRunner?)`            | Insert several rows                               |
| `updateById(where, data, queryRunner?)`       | Update matching rows (also available as `update`) |
| `deleteById(where, queryRunner?)`             | Delete matching rows (also available as `delete`) |

The underlying `repository`, `entity` and `dataSource` are `protected`, so a concrete repository can add its own queries.

## DTOs

Each entity has two DTO files:

- `<name>.entity.dto.ts`: `<Name>EntityDto` (mirrors the entity), `<Name>UpdateDto` (adds a validated `id`) and `<Name>GetDto`.
- `<name>.controller.dto.ts`: request and response DTOs of the endpoints, derived with `PickType`, `OmitType` and `PartialType`.

Every property has `@ApiProperty` and the matching `class-validator` decorators. Sensitive fields (such as `password`) are left out of response DTOs.

## Paged lists

Every list that can grow pages on the server with the same contract:

- Query: a DTO extending `PaginationQueryDto` (`common/dto/pagination.dto.ts`: `page` from 1, `limit` from 1 to 100,
  `order` `ASC`/`DESC`), plus the endpoint's own filters and a `sortBy` restricted with `@IsIn` to an allowlist of
  columns kept in the module's `constants/` (never a free column name).
- Answer: `PaginatedResponseDto<Item>` (`{ items, total, page, limit }`), documented with
  `@ApiPaginatedResponse(Item)`.
- Repository: `findPage()` with an `order` that ends in `id` so equal values keep their place across pages. A text
  search escapes `%`, `_` and `\` before `ILike`.

`GET /user/list-users` is the reference (`ListUsersQueryDto`, `UserRepository.findPageWithRole`). Small catalogs the
UI always needs whole (roles, actions, workspaces, permissions) are not paged.

## Adding an entity

1. Create `src/src/repositories/<name>/` with the structure shown above.
2. Entity: `extends BaseEntity` with explicit `@Column` types (`varchar` with `length`, `int`, `boolean`...).
3. DTOs, repository (`extends BaseRepository<Entity, EntityDto>`), service, controller and module. The controller uses `@UseGuards(AuthGuard('jwt'))` and `@ApiBearerAuth('access-token')` unless the route is public on purpose.
4. Routes go in `constants/<name>.endpoints.json` (`CONTROLLER_PATH` and `UPPER_SNAKE` keys). Swagger summaries go in `documentation/api-operation.ts`, used with `@ApiSwaggerResponse(API_OPERATION.X, API_ERRORS.X)`; `documentation/api-errors.ts` lists the catalog errors each endpoint can answer, and Swagger shows their codes with one example per language.
5. Register the module in `app.module.ts`. Entities are discovered by the glob `repositories/**/entities/*.entity.ts`, so they are not registered by hand.
6. Create the migration (see below) and add tests for the new logic.
7. Imports are grouped with comments (`// libraries`, `// services`, `// dto`, ...) and every new identifier must pass `cspell`.

## Database

- **Migrations** change the schema. Create them with the CLI, never by hand:

  ```bash
  cd src
  bun typeorm migration:create src/infrastructure/database/migrations/<Name>
  ```

  Implement `up()` and `down()` and verify run, revert, run (`make migration` and `make revert`). A migration may be edited until it is pushed; after that, create a new one.

- **Seeders** load the initial data per environment from `infrastructure/database/seeds/`: one `*.{local,qa,prod}.data.ts` per environment and a runner, selected by `APP_ENV` in `seeds/run.ts`. They must be idempotent. After a successful run, `run.ts` sets the `SEEDERS_ACTIVE` flag (table `system_constants`) to `false`, so later starts skip them. A failed run leaves the flag untouched and is retried. To run them again, set `status = true` for that key.

- **First admin and the catalog flag.** The catalog (workspaces, actions, permissions, roles) is seeded by its own runner, gated by the `CATALOG_SEEDERS_ACTIVE` flag in `system_constants` (same rules as `SEEDERS_ACTIVE`: set to `false` after a successful run, `status = true` to rerun; adding catalog data needs the flag reactivated). `POST /user/create-user` requires an existing admin, so the very first `admin` can only come from a seeder: if both flags are disabled before the seeders ever ran in an environment, the API has no way to create it. `qa` and `production` seed no users, so each deployment must create its first admin (a seeder of its own or SQL) on purpose.

- The container entrypoint (`scripts/docker-entrypoint.sh`) runs the migrations and then the seeders before starting the app. In `local` it uses `ts-node` over `src/`; elsewhere it uses the compiled `dist/`.

## Health probes

`GET /api/v1/health` (liveness) answers while the process is alive and touches no dependency. `GET /api/v1/ready` (readiness) runs `SELECT 1` against the database and `PING` against Redis (1 s each) and reports both in the body (`{ "status": "ready", "database": "up", "redis": "up" }`); when either fails it answers `503` with `{ "status": "unavailable", "database": "up", "redis": "down" }` (each field says which one). Neither requires authentication and neither exposes internal details in its body.

## Maintenance mode

A global guard (`core/maintenance/`) closes the whole API with `503`, error code `MAINTENANCE-001` and a `Retry-After` header while the `MAINTENANCE_MODE` row of `system_constants` has `status = true`. There is no endpoint: the operator changes the row in the database, with no deploy, and each instance sees it within 10 seconds (in-memory cache). `value` is the `Retry-After` in seconds (1 to 86400; empty or invalid means 300). No row means the API is open. Note that this is the opposite of `SEEDERS_ACTIVE`, where `status = false` is what stops the seeders.

```sql
-- ON
INSERT INTO system_constants ("key", "name", "description", "value", "status")
VALUES ('MAINTENANCE_MODE', 'MAINTENANCE_MODE', 'Maintenance mode: status = true closes the API with 503.', '300', true)
ON CONFLICT ("key") DO UPDATE SET "status" = true, "value" = EXCLUDED."value";

-- OFF
UPDATE system_constants SET "status" = false WHERE "key" = 'MAINTENANCE_MODE';
```

- `/health` and `/ready` keep answering (`@SkipMaintenance()`), so the orchestrator does not restart a healthy container. Add the decorator to any other route that must stay open.
- To test while it is on, send the header `maintenance-bypass: <MAINTENANCE_BYPASS_SECRET>` (optional variable, 32+ characters; empty disables the bypass).
- If the database cannot be read, the guard keeps the last known value, or lets requests through if it has none.
- Limit: the guard answers only while the process is up. While the container restarts or the entrypoint runs the migrations, the proxy or orchestrator answers instead; covering that window needs a page at the edge.

**Graceful shutdown.** `main.ts` enables Nest's shutdown hooks, and `ShutdownService` runs them on SIGTERM/SIGINT:
`/ready` answers `503` with `{ "status": "shutting-down" }` at once (`/health` stays `200`), the app waits
`SHUTDOWN_DRAIN_DELAY_MS` (5 s) so the proxy stops routing, the server closes letting in-flight requests finish, and
then the workers wait for the email job they are running and close, followed by Redis and the TypeORM pool. If it all takes longer than `SHUTDOWN_TIMEOUT_MS` (25 s) the process exits with code 1.
`compose.yaml`'s `stop_grace_period` (30 s) stays above that deadline, and the entrypoint `exec`s node so the signal
reaches it.

## Redis, queues and cache

Redis is a required service (`REDIS_URL`; the app does not start without it; `compose.local.yaml` runs it as
`base_redis`, `rediss://` for TLS elsewhere). Provider, persistence and backups per environment are each deployment's concern. It serves
two things:

- **Email queue (BullMQ).** Transactional emails (the verification code, the welcome email) are enqueued with
  `EmailQueueService.enqueue(template, to, params)` and sent by `EmailProcessor`, a worker in the same process (a
  second container with the same image can run it apart if a project has heavy jobs). The request never waits for
  React Email or the SMTP server. A failing send is retried 5 times with exponential backoff (`EMAIL_BACKOFF_DELAY_MS`,
  2 s to start); after the last attempt the job stays in Redis 7 days and an error is logged. Completed jobs are
  removed at once, because they held a code; a code job also carries its expiry and is skipped if it runs late. The
  job name is the template key: the code never appears in a job name, an id or a log. If Redis does not answer when
  enqueueing, the request still answers and the error is logged (the email is lost, as it was before the queue when
  the process died). A new email is enqueued the same way, never sent inline.
- **Permissions cache.** `PermissionsResolverService` caches each user's effective permission keys (`permissions:user:<id>`,
  `PERMISSIONS_CACHE_TTL_SECONDS`, 5 minutes). Redis down means a cache miss: permissions come from PostgreSQL and
  nothing fails. Every write that can change what a user may do invalidates after its commit through
  `PermissionsCacheService`: a role's permissions (that role's users), a user's overrides or role (that user), and a
  workspace, action or permission update, removal or reactivation (everyone). **A new write path that touches roles,
  overrides or the catalog must call it too**, with a test that the next request sees the change. The seeders clear the
  cache keys when they run; a migration that edits the catalog does not (the entries expire on their own).
  Invalidation by role scans the keys (`SCAN`): fine for tens of users; at scale keep a set of user ids per role. If
  Redis is unreachable at the moment of a write, a stale entry lives at most until the TTL.

The integration suite runs against a real Redis on database index 15 (`TEST_REDIS_URL` must end in `/15`) and only
ever flushes that index.

## Files and the profile photo

Uploads go through `FileService` (`repositories/file/`) and a `FileStorage` driver (`common/storage/`, `S3_BUCKET`/`S3_REGION`: an
Amazon S3 bucket). Rules that hold for every upload:

- The type is detected from the **first bytes** (`file-signatures.ts`: png, jpeg, webp, gif, pdf); the declared `Content-Type` and the
  extension are ignored, and HTML or SVG are never accepted. The object is stored under a **generated key** (`<purpose>/<yyyy>/<mm>/<uuid>.<ext>`),
  never under the client's name, and the keys are never built from user input.
- Multer limits the size (`FILE_MAX_BYTES`, default 10 MB) and a route may narrow it, never widen it. An oversized file is a `413`
  (`FILE-001`); a type that is not allowed, a `415` (`FILE-002`).
- `POST /file/upload` is `@Idempotent()`; its fingerprint includes the SHA-256 of the file, so the same key with another file is a `422`.
  `GET /file/:id` returns the metadata and a `url` (the API route that streams the file; the bucket is private); the owner or
  `FILES_ADMINISTRATION.MANAGE` can read or delete it; delete is a soft delete and the nightly job removes object and row after 30 days.
- **Purpose.** Every file has a `purpose` (`common/constants/global/file-purposes.json`: `general`, `avatar`; a project adds its own). The `file.purpose` column is the source of truth (indexed with the owner). `StoreFileInput.purpose` is required and chosen only by the code that calls `FileService.store`: `POST /file/upload` stores `general`, `PUT /user-avatar/me` stores `avatar`, and the upload routes accept no form field (`fields: 0`), so a client can never pick one. An unknown purpose is a programming error and throws before anything is written. Size and type narrowing stay in the caller (`AVATAR_MAX_BYTES`, `AVATAR_ALLOWED_MIME`). `purpose` is not part of the file metadata answer.
- **Key prefix.** New objects are stored under `<purpose>/...` so the bucket can be browsed and given lifecycle or IAM rules per kind. Objects stored before purposes existed keep their `<yyyy>/<mm>/<uuid>.<ext>` key and are never moved: the bucket is mixed until old avatars age out. Nothing parses the prefix: reads, soft delete and the nightly purge use the row's `storageKey` ([ADR 0008](./adr/0008-file-purpose-is-a-column.md)).
- **Managed files.** `DELETE /file/:id` answers `409` (`FILE-005`) for a file whose purpose another flow manages (`avatar`), for the owner and for `FILES_ADMINISTRATION.MANAGE`; it is removed through `/user-avatar`, which also clears `users.avatarFileId`.
- The `file.driver` column records which driver holds each object (`s3`). Credentials are never variables of this project: they come from the AWS default chain. The test suites replace the storage with an in-memory double (`testing/in-memory-file-storage.ts`), so they never reach AWS.

**Profile photo** (`core/user-avatar/`): the photo is a `file` of the user and `users.avatarFileId` points to it. `PUT`/`DELETE
/user-avatar/me` replace or remove it (5 MB, png/jpeg/webp/gif; the previous file is soft-deleted in the same transaction, and a failed
change removes the new object). `GET /user-avatar/:userId` streams it to the user and to `USERS_ADMINISTRATION.VIEW`;
`DELETE /user-avatar/:userId` (moderation) needs `USERS_ADMINISTRATION.EDIT`. Responses carry `avatarFileId`, never storage details.

## Configuration and logging

- Configuration comes from environment variables read through `EnvironmentService`, which only reads `process.env`; see the table in the [README](../README.md#configuration). The app does not load `.env` files itself: Docker injects the variables (`env_file` in the compose files).
- Winston writes log files and console output in `local`. In every other environment the logs go to stdout as JSON, because the production container has a read-only filesystem. Winston is also Nest's logger, so every `new Logger(X.name)` shares the same format.
- **`env_file` and `docker compose restart`**: Compose only re-reads `env_file` when a container is created, not on `restart`. After changing `src/.env.local` (e.g. `CORS_ORIGINS`), use `docker compose -f compose.local.yaml up -d --force-recreate base_backend`, not `restart base_backend` — the latter keeps the old environment.

### Traceability

- **`x-request-id`**: `RequestContextMiddleware` (first middleware in `main.ts`) reuses the incoming `x-request-id` or generates a UUID, stores it in an `AsyncLocalStorage` (`common/context/request-context.ts`) and returns it in the response header. Every log line carries `requestId` (and `userId` once the user is authenticated), so all logs, `log` rows and `log_error` rows of one request can be joined by that id. Error responses also include `requestId` in the body.
- **Access log**: one line per request (`METHOD url status duration`), level by status (5xx error, 4xx warn). Headers and body are never logged there.
- **`log_error`** (`repositories/logs-error`): `GlobalExceptionFilter` stores every exception with stack, status, `errorCode` (the `code` of the `AppException` catalog entry), the message always in English, and a redacted request. Unexpected errors answer `Internal server error`; the detail stays in the table. Persisting never throws and never delays the response.
- **`log`** (`repositories/log`): audit trail of the handlers marked with `@Audit({ action, module })`, for both success and failure, with a redacted body and the actor (user id, or the masked email on public routes; the second login step `POST /authentication/mfa` records the user id of its valid challenge, never the code or the token).
- **Redaction** (`common/utils/redact.ts`): keys such as `password`, `token`, `authorization`, `secret`, `cookie`, `credential-*` and `code` are masked, and long values are truncated, before anything is persisted.
- **Reading the logs**: there are no HTTP endpoints; query the `log` and `log_error` tables directly (e.g. `SELECT * FROM log_error WHERE "requestId" = '<x-request-id>'`).
- **Retention**: not automated. Both tables grow without limit until a cleanup job is added.

## Observability

Tracing and error reporting are **off unless configured** ([ADR 0006](./adr/0006-observability-off-unless-configured.md)).

- **Start-up order**: `src/instrumentation.ts` is the first import of `main.ts`. The OpenTelemetry instrumentations patch `express` and `pg` when those modules are loaded, so tracing must start before the application imports them; with CommonJS this needs no change to the start command (`node dist/main`).
- **Tracing** (`common/observability/tracing.ts`, `startTracing`): with `OTEL_EXPORTER_OTLP_ENDPOINT` set it starts a `NodeSDK` with only the `http`, `express` and `pg` instrumentations and the OTLP/HTTP exporter (it appends `/v1/traces` to the base URL). Unset, it returns without creating anything. The sampler is `ParentBased(TraceIdRatio)` with `OTEL_TRACES_SAMPLER_ARG` (default `0.1`, `1` in `local`): a request that arrives with a sampled parent keeps the parent's decision. `OTEL_SERVICE_NAME` defaults to `base-nestjs-ts`.
- **Shutdown**: `ShutdownService.onApplicationShutdown` flushes the pending spans and the Sentry queue once the HTTP server has drained; a failing flush is logged and never blocks the shutdown, and the shutdown deadline still applies.
- **Logs**: the Winston format that adds `requestId` also adds `traceId` and `spanId` of the active span, so a log line, a `log_error` row and a trace of one request are joined by those ids. With tracing off the two fields are absent.
- **Sentry** (`common/observability/sentry.ts`, `@sentry/nestjs`): initialized in `instrumentation.ts` only when `SENTRY_DSN` is set, errors only. No default integration is installed and the SDK does not register its own tracer provider, so it never instruments `http` or `express` a second time next to OpenTelemetry. `GlobalExceptionFilter` calls `captureServerError` for status 500 and up (never for the catalog's 4xx, and the generic `SentryGlobalFilter` is not used), with the tag `requestId` and the user id. `beforeSend` (`scrubSentryEvent`) removes the body, headers, cookies and query string, keeps method and path, reduces the user to its id and redacts `extra` and `contexts` with `redact()`.
- **Tests**: `tracing.integration.spec.ts` runs a request over the real database and reads the HTTP and `pg` spans from an in-memory exporter (patching works inside vitest, so no child process is needed); `sentry.spec.ts` checks the event (tags, user, nothing from the request), that 4xx are not sent and that OpenTelemetry and Sentry work in the same process.

## Error handling

- **Code and message are separate.** Each `constants/*.errors.json` entry is `{ "code": "USER-001", "messages": { "en": "...", "es": "..." } }`. Services throw `new AppException(ERRORS.X, HttpStatus.CONFLICT)` (`common/exceptions/app.exception.ts`); `GlobalExceptionFilter` reads the code directly, with no parsing of the text.
- **Response**: `{ statusCode, errorCode, message, requestId, timestamp }`. `errorCode` is the stable contract the client decides on; `message` is text for people.
- **Language**: `RequestContextMiddleware` reads `Accept-Language` and stores the `locale` in the request context. `message` uses it; any language that is not supported falls back to `en`. `log_error.message` is always English.
- **Adding a language**: add it to `SUPPORTED_LOCALES` (`common/constants/global/locale.constants.ts`) and a key per entry in every catalog. `common/constants/error-catalog.spec.ts` fails on a missing language or a repeated code.
- **Translation engine**: `ErrorMessageService` is the only place that turns an entry into text, so it can be replaced by a library such as `nestjs-i18n` without touching the throw sites.
- **Not covered yet**: `ValidationPipe` messages (class-validator) and the exceptions thrown without a catalog entry (`jwt.strategy`, `argon2`, `json-web-token`, `nodemailer`, `health`) keep their English text and carry no `errorCode`.

## Authentication and session security

Follows API2 of the wiki security policy.

- **Access token**: JWT signed and verified with a **fixed algorithm** (`HS256`; `alg=none` and any other algorithm are rejected) and a lifetime of at most **15 minutes** (`JWT_ACCESS_EXPIRES_IN_SECONDS`, never above 900). The verification also applies `maxAge`, so old tokens without `exp` stop working. Its payload is `{ id, amr }`, where `amr` is `pwd` (password), `otp` (verification code) or `refresh`. `SECRET_KEY` must have at least 32 characters or the app does not start.
- **Refresh token**: opaque random value (256 bits) returned at login and at the verification code. Only its SHA-256 hash is stored (`refresh_token`). `POST /authentication/refresh` **rotates** it: each token works once and is answered with a new one of the same family. Its lifetime is **absolute**: it starts at login (`REFRESH_TOKEN_TTL_SECONDS`, default 7 days) and rotations inherit the same expiry, so a session always ends. Presenting a token that was already used revokes the whole family. `logout`, a password change and a disabled user revoke the tokens too.
- **Passwords**: `argon2id` with explicit parameters (`common/constants/services/argon2.constants.ts`: 64 MiB, 3 passes, 1 lane). A hash made with weaker parameters is upgraded at the next successful login. Login spends the same hashing work on unknown emails, so timing does not reveal which accounts exist, and always answers `false` for both cases.
- **Rate limiting** (`@nestjs/throttler`, in memory per container): every route has 100 requests per minute per IP. Auth routes are stricter (`THROTTLE` in `common/constants/global/throttle.constants.ts`): a `default` limit per IP and an `account` limit per IP plus the targeted account (email or `credential-identifier`, hashed). A blocked request answers `429` with `GLOBAL-003`. Set `TRUST_PROXY_HOPS` behind a reverse proxy, otherwise every client looks like the proxy.
- **HTTP hardening** (`common/config/http-security.config.ts`, API8 and API4), applied by `main.ts` and by the test app: security headers set by our own middleware (HSTS, `nosniff`, `Referrer-Policy` and a CSP that forbids everything on the API; the Scalar page `/api/v1/documentation` is served without CSP because it needs its own scripts), CORS limited to the origins in `CORS_ORIGINS` (none if empty), request bodies up to `1mb` (`413` above), and server timeouts (`requestTimeout` 10 s, `headersTimeout` 10 s, `keepAliveTimeout` 5 s). Body-parser errors (too large, malformed JSON) answer their own `4xx`, never `500`.
- **Lockout** (`repositories/user/services/login-lockout.service.ts`): 5 failed logins lock the account for 3 minutes; every new lockout doubles the time up to 4 times, and a successful login clears it. The locked answer is `429` with `Retry-After`.
- **Verification codes**: generated with `crypto.randomInt`, valid for 10 minutes, destroyed after 5 wrong tries, and only the latest one of a user is valid.
- **Password recovery**: `recover-password` is protected: it needs the access token returned by `verification-code` (`amr=otp`, issued less than 5 minutes ago), and the account is the one in the token, never an id sent by the client. `change-password` also takes the account from the token.

## Identities and two-step verification

- **Identities** (`repositories/user-identity/`, table `user_identity`): one row per way an account can sign in (`provider`, `providerUserId`), unique per `(provider, providerUserId)` and per `(userId, provider)`. The migration backfilled one `password` identity per user (soft-deleted ones too) and `UserService.createForAdmin` and the user seeder create it for new accounts. Login still reads `users.password`; the table is for the providers a project adds ([social login recipe](./social-login.md)). Provider keys live in `common/constants/global/identity-providers.json`.
- **Switch**: `MFA_ENABLED` (default `false`) turns the second factor on. `MFA_ENCRYPTION_KEY` (32 bytes, base64) is required when it is on and the app refuses to start without it; `MFA_ISSUER` is the label in the authenticator app. With the switch off nothing changes, even for accounts enrolled earlier (the start log says so), and the `/mfa/*` routes answer `404`.
- **TOTP** (`common/service/totp.service.ts`, library `otpauth`): SHA-1, 6 digits, 30 s, one step of drift either way, and a code whose step is not greater than the last accepted one (`user_mfa.lastUsedStep`) is a replay. The secret is encrypted at rest with AES-256-GCM (`common/service/secret-cipher.service.ts`, `v1:<iv>:<tag>:<data>`). 10 recovery codes (`XXXXX-XXXXX`, 50 bits) are Argon2 hashes in `mfa_recovery_code`, shown once, spent on use and replaced as a set when regenerated. Beside each hash sits `lookupHash`, a hex HMAC-SHA-256 of the normalized code under a key derived with HKDF from `MFA_ENCRYPTION_KEY` (`SecretCipherService.keyedHash`, no extra variable): it finds the single candidate row, so an unknown code costs no Argon2 work, a right one exactly one, and the time no longer tells how many codes remain. Rotating `MFA_ENCRYPTION_KEY` invalidates the lookups together with the secrets.
- **The gate**: after a valid first factor, `login` and `verification-code` answer `{ mfaRequired: true, challengeToken, expiresInSeconds: 300 }` instead of a session (no refresh token, lockout not reset). The challenge is opaque, kept in Redis under its SHA-256 (`core/mfa/mfa-challenge.service.ts`), single use, 5 wrong codes kill it, and remembers whether the first factor was `pwd` or `otp`, so an enrolled user can still recover a password (emailed code, second factor, `recover-password` with the `otp` session). `POST /authentication/mfa` `{ challengeToken, code }` (TOTP or recovery code) answers the session, `false` for a wrong code (it counts toward the login lockout), `401 AUTH-005` for an unknown, expired or used challenge. The `account` throttler keys on the challenge token there.
- **Management** (`core/mfa/`, all `404` while the switch is off and refused to an account with a temporary password): `GET /mfa/status`, `POST /mfa/setup` (current password in `credential-auth`, checked before the `409`; a wrong one is `AUTH-008` and counts toward the login lockout, a missing header is `GLOBAL-001`; secret and `otpauth://` URI, shown once), `POST /mfa/confirm` (no password; recovery codes, shown once), `POST /mfa/disable` and `POST /mfa/recovery-codes` (current password in `credential-auth` plus a code; the code is inspected in every case but spent only when the password is right too, so a right code with a wrong password burns neither the TOTP step nor a recovery code). Disabling revokes every refresh token. Errors `AUTH-005` to `AUTH-008`. The answers that carry a secret are `@Idempotent({ redact })`: a replay answers `null` for those fields and the store never keeps them.
- **Not included**: an administrator reset (a user who loses device and recovery codes is locked out until a project adds one) and any real social provider. Why the challenge is opaque and the key separate: [ADR 0007](./adr/0007-mfa-challenge-opaque-and-stored.md). A login path added later must pass the same gate.

## API contract snapshot

`docs/openapi.json` is the OpenAPI document of the running app, checked in so a contract change is visible in the diff and the frontend can validate its mocks against it. `src/infrastructure/documentation/openapi.integration.spec.ts` builds the document and fails with a readable list of differences when it no longer matches; after an intended change run `bun run openapi:update` (from `src/`) and commit the file.

## Validation errors

A request that fails validation answers `400` with `errorCode: "VALIDATION-001"`, a catalog `message` and one entry in
`details` per failed constraint: `{ field, constraint, message }`. `field` is the dotted path (`overrides.0.effect`),
`constraint` the class-validator name (`isEmail`, `whitelistValidation` for an unknown property) and `message` comes
from `common/constants/global/validation-messages.json` in the language of `Accept-Language`. A constraint missing
from that catalog keeps class-validator's English text, so add it there when a DTO starts using a new decorator. The
submitted value is never echoed back.

## Soft delete

`BaseEntity.deletedAt` (`@DeleteDateColumn`) is in every table. `BaseRepository.softDelete()` sets it and TypeORM's
`find*` (and `findPage()`) skip those rows from then on; `restore()` clears it and `withDeleted: true` shows them. It
means _deleted for everyone_: `isActive`/`isState` keep meaning _disabled_ (still listed for admins). A soft-deleted
user cannot log in, refresh or use a token. Unique columns stay unique including deleted rows (a project that needs to
reuse an email adds a partial unique index). Raw SQL (`dataSource.query`) does not filter `deletedAt`: add the
condition by hand.

## Scheduled jobs

`@nestjs/schedule` runs `core/cleanup/CleanupTasks` every day at 03:00 (server time zone, `TZ`). It deletes refresh
tokens expired or revoked more than 7 days ago, codes expired more than 1 day ago and expired idempotency keys
(windows in `common/constants/global/cleanup.constants.ts`). Every replica fires the cron, but a PostgreSQL advisory
lock lets only one run; the others log "skipped". A failure is logged and never crashes the process.

## Creating and deleting users

An administrator creates users with `POST /user/create-user` (`USERS_ADMINISTRATION.CREATE`), served by `core/user-administration/`
because it combines the user, the role, the refresh tokens and the permission cache. The body is `{ name, nickName, email, roleId }`
and the answer `{ id }`: no password. The account is born pending (`mustChangePassword = true`) with a random password nobody knows
(only its Argon2 hash is stored), and the welcome email carries an **activation link** (`core/account-activation/`):
`APP_PUBLIC_URL/activate?token=…`, where the token is 32 random bytes, kept in Redis only as its SHA-256 for 48 hours and single use
(`GETDEL`). Issuing a new one cancels the previous one in the same Lua script. The person opens the link, the public page chooses a
password and calls `POST /authentication/activate` (token in the body, password in `credential-auth`, 10 to 128 characters). It answers `{ email }`, and the page signs the person in at once through the normal login with that email and the password just chosen. Any problem
with the token (unknown, expired, used, revoked, deleted account) answers the same `400 ACTIVATION-001`.

The administrator has two backups, both only for pending accounts (`409 ACTIVATION-002` otherwise, so they cannot take over an active
account) and only when the actor holds every effective permission of the target account or `PERMISSIONS_ADMINISTRATION.MANAGE`
(`403 USER-007` otherwise, so a pending administrator cannot be taken over by someone who can only create users): `POST /user/:id/resend-activation` (new link, the old one stops working) and `POST /user/:id/temporary-password` (a 16-character
password from `crypto.randomInt`, one of every class, no look-alike characters). The latter is the only place that password exists: it is
never emailed, logged or audited, the response is `Cache-Control: no-store`, `@Idempotent({ redact: ['temporaryPassword'] })` stores the
answer with that field nulled, and it cancels the pending link and ends the account's sessions. If Redis is down when the account is
created, the creation still succeeds and the administrator resends.

Role assignment is anti-escalation: only an actor with `PERMISSIONS_ADMINISTRATION.MANAGE` can assign any role; anyone else can only assign a role whose permissions are all among their own effective ones, otherwise `403 USER-007` (checked after `400 invalidRoleId`, the answer never lists the role's permissions).

The account is born with `users.mustChangePassword = true`. Login answers the flag next to the tokens, and
`PasswordChangeRequiredInterceptor` (a global interceptor, because global guards run before `AuthGuard('jwt')` and cannot see the
user yet) answers `403 GLOBAL-005` on every authenticated route that is not marked `@AllowPendingPasswordChange()`: `user/me`,
`change-password`, `recover-password`, `logout` and `validate-session`. Choosing a password (`change-password`, `recover-password`)
clears the flag through `UserService.setChosenPassword`; the transparent rehash at login uses `updatePassword` and never does.

`DELETE /user/:id` (`USERS_ADMINISTRATION.DELETE`) is a soft delete. It refuses your own account (`USER-005`) and the last active
administrator (`USER-006`): the active administrators are read `FOR UPDATE` inside the delete transaction, so two deletes racing
for the last two cannot both pass. After the commit the refresh tokens are revoked and the permission cache invalidated; the
access token stops working at once because `find*` skips soft-deleted rows. A deleted user frees the email and nickname (both are unique only among
accounts that are not deleted, `UniqueOnlyAmongActiveUsers`); restoring is not exposed, so nothing can collide.

## Idempotency

`@Idempotent()` on a state-changing route behind authentication (user creation and the two password changes use it)
makes a retried request safe. The client sends `Idempotency-Key: <uuid>`: the first call runs and its answer is
stored 24 hours in `idempotency_key`, scoped to the account; the same key with the same body returns that answer
without running the handler; a different body answers `422 IDEMPOTENCY-001`; the same key while the first call still
runs answers `409 IDEMPOTENCY-002`; a key that is not a UUID answers `400 IDEMPOTENCY-003`. A failing handler frees
the key. A new attempt with different data needs a new key. Only the body is hashed: credential headers are never
stored, and the answer of an `@Idempotent()` route must carry no secrets, unless the field is listed in `@Idempotent({ redact: [...] })`, which stores it nulled. The interceptor talks to the
`IDEMPOTENCY_STORE` interface (`common/idempotency`). `IDEMPOTENCY_STORE_DRIVER` picks the store: `postgres` (default, durable)
or `redis` (`SET NX EX`, Redis expires the keys itself, so the nightly purge has nothing to do). With the Redis driver a
Redis failure answers `503` instead of running the request unprotected, and keys are lost if Redis loses its data: use it
only where Redis is persistent or a repeated request is harmless.

## Compression

The app does not compress responses: the reverse proxy in front of it (Caddy, the ingress) does, once, for every
service. Compressing in Node as well would spend CPU twice and break the proxy's own `Content-Encoding` handling. A
deployment without a proxy adds the `compression` middleware in `main.ts`, not before.

## API versioning

The URL is `/api/<version>/<controller>`. `applyApiVersioning` (`common/config/api-versioning.config.ts`, used by
`main.ts` and the test app) sets the prefix `api` and Nest URI versioning with default version `1`: a controller that
declares no version is served at `/api/v1`, and one with `version: "2"` at `/api/v2`. An additive change (a new field, a new route, a new optional query
parameter) keeps `v1`. A **breaking change** (removing or renaming a field, changing a type, a status code or a
required parameter, as the paged `GET /user/list-users` did) creates `/api/v2` routes for the affected controller
with Nest URI versioning, and `v1` stays until its consumers move:

```ts
@Controller({ path: "user", version: "2" })
export class UserV2Controller {}
```

Both controllers call the same service; only the shape of the answer differs, and the OpenAPI document lists each one
under its own path. Remove `v1` once no client calls it. The documentation page stays at `/api/v1/documentation`: it is
not a controller, so versioning does not move it. `api-versioning.integration.spec.ts` shows the pattern with a v1 and a
v2 controller.

## Scalability

- New features are new folders under `repositories/` (an entity) or `core/` (a flow that combines entities).
- Each entity is encapsulated in its own module, so growing the system does not affect the rest.
- Under heavier load, services can be split into separate services or use queues for asynchronous work.

## Quality gate and risk levels

Every change made with Claude Code is checked in proportion to its risk. `.claude/scripts/risk-level.ts` computes the level from the files that changed (the **maximum of size and sensitivity**: three files in authentication are riskier than ten documents) and the `Stop` hook (`.claude/scripts/stop-gate.ts`) enforces it before the turn can finish. The hook never launches a subagent; it blocks the turn and says what to run.

| Level      | When                                                                                | Automatic checks                                                                                     | Review                                          | Score                         |
| ---------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------- |
| 0, trivial | No logic file changed (documentation, specs, constants, tooling)                    | Only the cheap checks on the edited files (`prettier`, `checkov`; `tsc` only if TypeScript changed)  | None                                            | No                            |
| 1, low     | 1 to 3 logic files, nothing sensitive                                               | The same, plus each logic file must have its spec and the unit specs touched must pass (no database) | One blocking pass, informative                  | No, no rounds                 |
| 2, medium  | More than 3 logic files, a new module or entity, or a change in progress in `.sdd/` | Full gate with the full suites (unit and integration)                                                | A fresh reviewer per round                      | Yes, pass mark 85, two rounds |
| 3, high    | Any sensitive path or an entity with a sensitive column                             | Full gate with the full suites                                                                       | A fresh adversarial reviewer per round (`opus`) | Yes, pass mark 90, two rounds |

Sensitive paths: `core/authentication`, `core/mfa`, `core/permissions-*`, `repositories/user*`, `migrations/`, `common/storage`, `common/idempotency`, Docker and compose files, `mise.toml` and `.env*`. An entity is also level 3 when it has an `@Exclude()` or a property named after a password, secret, token, hash or national id.

A scored change (levels 2 and 3) gets 0-100: 60 points from the objective checks (`tsc`, `eslint`, `cspell`, `prettier`, `checkov`, both test suites, a spec for the new logic) and 40 from the review (conventions, architecture, security, tests). It passes at the mark of its level with no hard gate failing. At most two correction rounds follow, then it goes to the user; each round is recorded in `.sdd/<slug>/quality.md` (`adhoc` when there is no SDD change). The reviewer is always a fresh subagent, never the one that wrote the code, and it only judges the files of the change.

To change a threshold, a sensitive path, the reviewer model or the pass mark, edit `MAX_LOGIC_LOW`, `SENSITIVE`, `REVIEWER_MODEL` and `PASS_MARK` in `.claude/scripts/risk-level.ts`. The steps are in the `quality-gate` skill (`.claude/skills/quality-gate/SKILL.md`).

## Trade-offs

**Advantages**: clear separation of concerns, code that is easier to test and maintain, modularity that scales, and adaptability to technology changes.

**Disadvantages**: a steeper learning curve, it can feel excessive for tiny projects, and more files and structure.
