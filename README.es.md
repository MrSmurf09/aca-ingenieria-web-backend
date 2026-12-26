# base-nestjs-ts

> [🇬🇧 English](./README.md) · 🇪🇸 **Español**

<!-- synced-with: README.md @ bd2f41ac2ba057eae65b726b9e8836ea2a45867c -->

Plantilla base para APIs REST con NestJS: TypeScript, TypeORM y PostgreSQL, con autenticación JWT, documentación OpenAPI con Scalar, migraciones, seeders por ambiente y una imagen Docker de producción endurecida. Otros equipos la clonan, así que debe mantenerse libre de código específico de un cliente.

> La arquitectura y cómo agregar una entidad están en [docs/architecture.es.md](./docs/architecture.es.md).

## Stack

| Área         | Tecnología                                                                  |
| ------------ | --------------------------------------------------------------------------- |
| Runtime      | Node.js 24 (Bun es solo el gestor de paquetes)                              |
| Framework    | NestJS 12                                                                   |
| Persistencia | TypeORM 1 con PostgreSQL                                                    |
| Auth         | JWT (Passport) y hash de contraseñas con argon2                             |
| Docs de API  | OpenAPI (`@nestjs/swagger`) renderizado por Scalar, tras un login de sesión |
| Logs         | Winston (archivos y consola en `local`, JSON por stdout en el resto)        |
| Herramientas | mise, lefthook                                                              |

Las versiones exactas están fijadas en `mise.toml` y `src/package.json`.

## Inicio rápido

Prerrequisitos: [mise](https://mise.jdx.dev) y Docker.

```bash
mise trust && mise run setup               # herramientas, git hooks y dependencias
cp src/.env.local.example src/.env.local   # luego completa los valores
mise run dev                               # API + PostgreSQL con Docker
```

| Qué                | URL                                          |
| ------------------ | -------------------------------------------- |
| API                | `http://localhost:3002/api/v1`               |
| Referencia de API  | `http://localhost:3002/api/v1/documentation` |
| Probe de liveness  | `http://localhost:3002/api/v1/health`        |
| Probe de readiness | `http://localhost:3002/api/v1/ready`         |

La referencia de API (Scalar) pide el `SWAGGER_USER` y el `SWAGGER_PASSWORD` definidos en `src/.env.local`.

## Comandos

Ejecútalos desde la raíz del repositorio.

| Comando                           | Qué hace                                                                 |
| --------------------------------- | ------------------------------------------------------------------------ |
| `make dev` / `mise run dev`       | Construye y levanta el stack local (API + PostgreSQL)                    |
| `make migration` / `make revert`  | Ejecuta / revierte la última migración de TypeORM en el contenedor local |
| `make seed`                       | Ejecuta los seeders en el contenedor local                               |
| `make test`                       | Ejecuta los tests                                                        |
| `make build`                      | Compila el proyecto (`nest build`)                                       |
| `make stop` / `make down`         | Detiene / elimina el stack local                                         |
| `make prod-up` / `make prod-down` | Construye y ejecuta / detiene la imagen de producción                    |

Cada target de `make`, salvo `down-volumes` y `down-all` (borran volúmenes), también existe como `mise run <nombre>`.

Dentro de `src/` los scripts habituales son `bun run build`, `bun run test`, `bun run lint:spell` y `bun tsc --noEmit`.

## Configuración

Copia `src/.env.local.example` a `src/.env.local` para el desarrollo local. Los valores reales nunca se commitean (`.env.*` está ignorado, salvo el ejemplo).

| Variable                                                                 | Propósito                                                                                                          |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `APP_ENV`                                                                | `local`, `qa` o `production`                                                                                       |
| `PORT`                                                                   | Puerto en el que escucha la API                                                                                    |
| `SECRET_KEY`                                                             | Clave para firmar y verificar el JWT (mínimo 32 caracteres, obligatoria)                                           |
| `JWT_ACCESS_EXPIRES_IN_SECONDS`                                          | Vida del access token, por defecto y máximo `900`                                                                  |
| `REFRESH_TOKEN_TTL_SECONDS`                                              | Vida absoluta del refresh token en segundos (desde el login), por defecto `604800` (7 días)                        |
| `TRUST_PROXY_HOPS`                                                       | Proxies inversos delante de la app, por defecto `0`; configúralo para que el rate limit vea la IP real del cliente |
| `CORS_ORIGINS`                                                           | Orígenes de navegador permitidos por CORS, separados por comas; vacío o ausente no permite ninguno                 |
| `SESSION_SECRET`                                                         | Secreto de la sesión del login de la documentación                                                                 |
| `SWAGGER_USER`, `SWAGGER_PASSWORD`                                       | Credenciales del login de la documentación                                                                         |
| `HOST_DB`, `PORT_DB`, `USER_NAME_DB`, `PASSWORD_DB`, `NAME_DB`           | Conexión a PostgreSQL                                                                                              |
| `HOST_MAIL`, `PORT_MAIL`, `USER_PROVIDER_MAIL`, `PASSWORD_PROVIDER_MAIL` | Servidor SMTP usado para enviar correos                                                                            |
| `MFA_ENABLED`                                                            | `true` activa la verificación en dos pasos (TOTP) y las rutas `/mfa`, por defecto `false`                          |
| `MFA_ENCRYPTION_KEY`                                                     | 32 bytes aleatorios en base64 que cifran los secretos TOTP; obligatoria con `MFA_ENABLED=true`                     |
| `MFA_ISSUER`                                                             | Etiqueta que muestra la app autenticadora, por defecto `base-nestjs-ts`                                            |
| `S3_BUCKET`, `S3_REGION`                                                 | Bucket (privado) y región de Amazon S3 para los archivos subidos; obligatorias, la app no arranca sin ellas        |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`                                     | Opcionales, solo para un servicio compatible con S3 que no sea AWS                                                 |
| `FILE_MAX_BYTES`, `FILE_ALLOWED_MIME`                                    | Mayor subida en bytes (por defecto 10 MB, máximo 100 MB) y los tipos permitidos                                    |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                                            | URL base del colector OTLP/HTTP; sin definir, el trazado queda apagado                                             |
| `OTEL_SERVICE_NAME`                                                      | Nombre del servicio en las trazas, por defecto `base-nestjs-ts`                                                    |
| `OTEL_TRACES_SAMPLER_ARG`                                                | Proporción de trazas nuevas registradas, de 0 a 1; por defecto `0.1` (`1` con `APP_ENV=local`)                     |
| `SENTRY_DSN`                                                             | DSN del proyecto de Sentry; sin definir, no se reporta ningún error                                                |

## Resumen de la API

Todas las rutas viven bajo el prefijo `/api/v1`. Las rutas marcadas con candado necesitan un token `Bearer` (JWT).

| Método | Ruta                                | Propósito                                                    | Auth |
| ------ | ----------------------------------- | ------------------------------------------------------------ | ---- |
| `GET`  | `/health`                           | Probe de liveness                                            |      |
| `GET`  | `/ready`                            | Probe de readiness (revisa la BD)                            |      |
| `POST` | `/authentication/validate-email`    | Inicia la recuperación: siempre responde un ticket           |      |
| `POST` | `/authentication/verification-code` | Verifica un código y entrega una sesión                      |      |
| `POST` | `/authentication/login`             | Inicia sesión (access y refresh token)                       |      |
| `POST` | `/authentication/mfa`               | Termina un login con el segundo factor                       |      |
| `POST` | `/authentication/refresh`           | Cambia un refresh token por un par nuevo                     |      |
| `POST` | `/authentication/logout`            | Revoca la sesión                                             | 🔒   |
| `POST` | `/authentication/change-password`   | Cambia la contraseña                                         | 🔒   |
| `POST` | `/authentication/recover-password`  | Establece una nueva contraseña (requiere un código reciente) | 🔒   |
| `POST` | `/user/create-user`                 | Crea un usuario                                              | 🔒   |
| `PUT`  | `/user/update-user`                 | Actualiza al usuario autenticado                             | 🔒   |

El contrato completo, con los esquemas de petición y respuesta, está en la referencia de API.

## Imagen de producción

`make prod-up` construye la etapa `runtime` del `Dockerfile` y la inicia con `compose.yaml`. Necesita un archivo `src/.env.production` (no versionado) y una base de datos alcanzable. El contenedor corre como usuario no root, con sistema de archivos de solo lectura y sin capabilities extra, escucha en el puerto `8080` y reporta su salud mediante el `HEALTHCHECK`. Al arrancar ejecuta las migraciones y los seeders (`scripts/docker-entrypoint.sh`).

## Documentación

- [docs/architecture.es.md](./docs/architecture.es.md) — capas, estructura del proyecto y cómo agregar una entidad

## Licencia

Proyecto académico (`UNLICENSED`).
