# base-nestjs-ts

> 🇬🇧 **English** · [🇪🇸 Español](./README.es.md)

Base template for NestJS REST APIs: TypeScript, TypeORM and PostgreSQL, with JWT authentication, OpenAPI docs with Scalar, migrations, per-environment seeders and a hardened production Docker image. Other teams clone it, so it must stay free of client-specific code.

> The architecture and how to add an entity are in [docs/architecture.md](./docs/architecture.md).

## Stack

| Area        | Technology                                                             |
| ----------- | ---------------------------------------------------------------------- |
| Runtime     | Node.js 24 (Bun is only the package manager)                           |
| Framework   | NestJS 12                                                              |
| Persistence | TypeORM 1 with PostgreSQL                                              |
| Auth        | JWT (Passport) and argon2 password hashing                             |
| API docs    | OpenAPI (`@nestjs/swagger`) rendered by Scalar, behind a session login |
| Logging     | Winston (files and console in `local`, JSON on stdout elsewhere)       |
| Tooling     | mise, lefthook                                                         |

Exact versions are pinned in `mise.toml` and `src/package.json`.

## Quick start

Prerequisites: [mise](https://mise.jdx.dev) and Docker.

```bash
mise trust && mise run setup               # tools, git hooks and dependencies
cp src/.env.local.example src/.env.local   # then fill in the values
mise run dev                               # API + PostgreSQL with Docker
```

| What            | URL                                          |
| --------------- | -------------------------------------------- |
| API             | `http://localhost:3002/api/v1`               |
| API reference   | `http://localhost:3002/api/v1/documentation` |
| Liveness probe  | `http://localhost:3002/api/v1/health`        |
| Readiness probe | `http://localhost:3002/api/v1/ready`         |

The API reference (Scalar) asks for the `SWAGGER_USER` and `SWAGGER_PASSWORD` defined in `src/.env.local`.

## Commands

Run them from the repository root.

| Command                           | What it does                                                       |
| --------------------------------- | ------------------------------------------------------------------ |
| `make dev` / `mise run dev`       | Build and start the local stack (API + PostgreSQL)                 |
| `make migration` / `make revert`  | Run / revert the last TypeORM migration inside the local container |
| `make seed`                       | Run the seeders inside the local container                         |
| `make test`                       | Run the tests                                                      |
| `make build`                      | Compile the project (`nest build`)                                 |
| `make stop` / `make down`         | Stop / remove the local stack                                      |
| `make prod-up` / `make prod-down` | Build and run / stop the production image                          |

Every `make` target except `down-volumes` and `down-all` (they delete volumes) also exists as `mise run <name>`.

Inside `src/` the usual scripts are `bun run build`, `bun run test`, `bun run lint:spell` and `bun tsc --noEmit`.

## Configuration

Copy `src/.env.local.example` to `src/.env.local` for local development. Real values are never committed (`.env.*` is ignored, except the example).

| Variable                                                                 | Purpose                                                                                                   |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| `APP_ENV`                                                                | `local`, `qa` or `production`                                                                             |
| `PORT`                                                                   | Port the API listens on                                                                                   |
| `SECRET_KEY`                                                             | Key used to sign and verify the JWT (at least 32 characters, required)                                    |
| `JWT_ACCESS_EXPIRES_IN_SECONDS`                                          | Access token lifetime, default and maximum `900`                                                          |
| `REFRESH_TOKEN_TTL_SECONDS`                                              | Absolute refresh token lifetime in seconds (from login), default `604800` (7 days)                        |
| `TRUST_PROXY_HOPS`                                                       | Reverse proxies in front of the app, default `0`; set it so rate limits see the real client IP            |
| `CORS_ORIGINS`                                                           | Comma-separated browser origins allowed by CORS; empty or missing allows none                             |
| `SESSION_SECRET`                                                         | Secret of the docs login session                                                                          |
| `SWAGGER_USER`, `SWAGGER_PASSWORD`                                       | Credentials of the docs login                                                                             |
| `HOST_DB`, `PORT_DB`, `USER_NAME_DB`, `PASSWORD_DB`, `NAME_DB`           | PostgreSQL connection                                                                                     |
| `HOST_MAIL`, `PORT_MAIL`, `USER_PROVIDER_MAIL`, `PASSWORD_PROVIDER_MAIL` | SMTP server used to send emails                                                                           |
| `MFA_ENABLED`                                                            | `true` turns on two-step verification (TOTP) and the `/mfa` routes, default `false`                       |
| `MFA_ENCRYPTION_KEY`                                                     | 32 random bytes in base64 that encrypt the TOTP secrets; required when `MFA_ENABLED=true`                 |
| `MFA_ISSUER`                                                             | Label the authenticator app shows, default `base-nestjs-ts`                                               |
| `S3_BUCKET`, `S3_REGION`                                                 | Amazon S3 bucket (private) and region for uploaded files; required, the app refuses to start without them |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`                                     | Optional, only for an S3-compatible service that is not AWS                                               |
| `FILE_MAX_BYTES`, `FILE_ALLOWED_MIME`                                    | Largest upload in bytes (default 10 MB, at most 100 MB) and the allowed types                             |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                                            | Base URL of the OTLP/HTTP collector; unset means tracing is off                                           |
| `OTEL_SERVICE_NAME`                                                      | Service name in the traces, default `base-nestjs-ts`                                                      |
| `OTEL_TRACES_SAMPLER_ARG`                                                | Share of new traces recorded, 0 to 1; default `0.1` (`1` when `APP_ENV=local`)                            |
| `SENTRY_DSN`                                                             | Sentry project DSN; unset means no error is reported                                                      |

## API overview

All routes live under the `/api/v1` prefix. Routes marked with a lock need a `Bearer` token (JWT).

| Method | Route                               | Purpose                                  | Auth |
| ------ | ----------------------------------- | ---------------------------------------- | ---- |
| `GET`  | `/health`                           | Liveness probe                           |      |
| `GET`  | `/ready`                            | Readiness probe (checks the DB)          |      |
| `POST` | `/authentication/validate-email`    | Start recovery: always answers a ticket  |      |
| `POST` | `/authentication/verification-code` | Verify a code and get a session          |      |
| `POST` | `/authentication/login`             | Log in (access and refresh token)        |      |
| `POST` | `/authentication/mfa`               | Finish a login with the second factor    |      |
| `POST` | `/authentication/refresh`           | Exchange a refresh token for a new pair  |      |
| `POST` | `/authentication/logout`            | Revoke the session                       | 🔒   |
| `POST` | `/authentication/change-password`   | Change the password                      | 🔒   |
| `POST` | `/authentication/recover-password`  | Set a new password (needs a recent code) | 🔒   |
| `POST` | `/user/create-user`                 | Create a user                            | 🔒   |
| `PUT`  | `/user/update-user`                 | Update the authenticated user            | 🔒   |

The full contract, with request and response schemas, is in the API reference.

## Production image

`make prod-up` builds the `runtime` stage of the `Dockerfile` and starts it with `compose.yaml`. It needs a `src/.env.production` file (not versioned) and a reachable database. The container runs as a non-root user, with a read-only filesystem and no extra capabilities, listens on port `8080` and reports its health through the `HEALTHCHECK`. On start it runs the migrations and the seeders (`scripts/docker-entrypoint.sh`).

## Documentation

- [docs/architecture.md](./docs/architecture.md) — layers, project structure and how to add an entity

## License

Academic project (`UNLICENSED`).
