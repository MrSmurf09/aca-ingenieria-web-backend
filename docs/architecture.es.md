# Arquitectura

> [🇬🇧 English](./architecture.md) · 🇪🇸 **Español**

<!-- synced-with: docs/architecture.md @ b33ca36bcf131846174f0acdbcdfcec7f5dd077e -->

Este documento describe cómo está organizado `base-nestjs-ts` y cómo extenderlo. El código vive en `src/src`. El proyecto sigue una arquitectura modular por capas inspirada en Clean Architecture.

## Por qué una arquitectura por capas

- **Separación de responsabilidades**: cada capa tiene una sola función (HTTP, lógica de negocio, persistencia).
- **Escalabilidad**: las funcionalidades nuevas son módulos nuevos y no tocan los existentes.
- **Mantenibilidad**: archivos pequeños y enfocados son más fáciles de leer, probar y revisar.
- **Reutilización**: las piezas compartidas viven en `common/` y se escriben una sola vez.

## Estructura del proyecto

```text
src/src/
├── app.module.ts            # Módulo raíz: registra cada módulo de funcionalidad
├── main.ts                  # Arranque: prefijo /api/v1, validación, referencia de API, sesión, logs
├── repositories/            # Una carpeta por entidad; es dueña de su controller y service
│   ├── user/
│   │   ├── constants/       # <nombre>.endpoints.json (rutas) y <nombre>.errors.json
│   │   ├── documentation/   # api-operation.ts (resúmenes de Swagger), api-errors.ts (errores por endpoint)
│   │   ├── dto/             # user.entity.dto.ts y user.controller.dto.ts
│   │   ├── entities/        # user.entity.ts
│   │   ├── repositories/    # user.repository.ts
│   │   ├── user.controller.ts
│   │   ├── user.service.ts
│   │   └── user.module.ts   # Exporta solo UserService
│   └── code-sms/
├── core/                    # Casos de uso que combinan varias entidades
│   ├── authentication/      # Usa UserService y CodeSmsService, nunca sus repositorios
│   └── health/              # Probes /health (liveness) y /ready (readiness)
├── common/                  # Código compartido. CommonModule es @Global
│   ├── entities/            # BaseEntity (id, createdAt, updatedAt, deletedAt)
│   ├── repositories/        # BaseRepository
│   ├── service/             # Argon, Base64, JWT, Nodemailer, Environment
│   ├── strategies/          # Estrategia JWT
│   └── dto/, constants/
└── infrastructure/          # Conexiones a terceros y aspectos técnicos
    ├── database/            # data-source.ts, migrations/ y seeds/
    ├── documentation/       # Documento OpenAPI, referencia Scalar, decoradores y middleware de login
    └── winston/             # Logger (Winston) con contexto por petición
```

## Reglas de capas

`Controller -> Service -> Repository`

- **Controller**: solo HTTP (DTOs, guards, Swagger). Nunca toca un repositorio.
- **Service**: lógica de negocio. Es el único consumidor del repositorio de su entidad. Otros módulos usan el **service** de una entidad (mediante `exports`), nunca su repositorio.
- **Repository**: extiende `BaseRepository<Entity, EntityDto>`.
- **Module**: provee su service y su repositorio y exporta **solo el service**.
- **Dirección de dependencias**: `core -> repositories -> common`, siempre en un solo sentido. Si aparece un ciclo, extrae la lógica compartida a un tercer módulo antes de recurrir a `forwardRef`.
- **Servicios transversales** (hash, JWT, correo, entorno) se agregan a `CommonModule`, que es global, en lugar de redeclararlos en cada módulo.
- **Efectos secundarios** (por ejemplo el correo de bienvenida) se llaman directamente desde el service dentro de un `try/catch`. No hay eventos ni CQRS. Si hacen falta varios efectos desacoplados o colas, agrega `@nestjs/event-emitter`.
- **Correos**: cada correo es un componente de React Email en `common/emails/` (con un `MailLayout` compartido), renderizado a HTML por `NodemailerService.getHtmlTemplate` (asíncrono) y enviado con nodemailer. Los textos vienen de `mail-templates.json` y el estilo de `common/emails/mail-styles.ts` como estilos en línea (el único lugar donde el proyecto los permite, porque los clientes de correo descartan los bloques `<style>`). Para añadir uno: skill `new-email-template`.

## BaseRepository

`BaseRepository<T, C>` recibe solo la entidad (`T`) y su DTO principal (`C`). Todos los métodos aceptan un `queryRunner` opcional para que la misma llamada pueda unirse a una transacción.

| Método                                        | Propósito                                                 |
| --------------------------------------------- | --------------------------------------------------------- |
| `find(queryRunner?)`                          | Query builder para consultas personalizadas               |
| `findById(where, queryRunner?)`               | Una fila o `null`                                         |
| `findAll(where, queryRunner?)`                | Todas las filas que coinciden                             |
| `findPage(options, queryRunner?)`             | Una página y el total (`[items, total]`)                  |
| `softDelete` / `restore(where, queryRunner?)` | Marca filas como borradas / las recupera                  |
| `create(data, queryRunner?)`                  | Inserta una fila                                          |
| `createList(data[], queryRunner?)`            | Inserta varias filas                                      |
| `updateById(where, data, queryRunner?)`       | Actualiza las filas que coinciden (también como `update`) |
| `deleteById(where, queryRunner?)`             | Elimina las filas que coinciden (también como `delete`)   |

Los miembros `repository`, `entity` y `dataSource` son `protected`, así que un repositorio concreto puede agregar sus propias consultas.

## DTOs

Cada entidad tiene dos archivos de DTO:

- `<nombre>.entity.dto.ts`: `<Nombre>EntityDto` (refleja la entity), `<Nombre>UpdateDto` (agrega un `id` validado) y `<Nombre>GetDto`.
- `<nombre>.controller.dto.ts`: DTOs de petición y respuesta de los endpoints, derivados con `PickType`, `OmitType` y `PartialType`.

Cada propiedad lleva `@ApiProperty` y los decoradores de `class-validator` que correspondan. Los campos sensibles (como `password`) se excluyen de los DTOs de respuesta.

## Listados paginados

Todo listado que puede crecer pagina en el servidor con el mismo contrato:

- Consulta: un DTO que extiende `PaginationQueryDto` (`common/dto/pagination.dto.ts`: `page` desde 1, `limit` de 1 a
  100, `order` `ASC`/`DESC`), más los filtros propios del endpoint y un `sortBy` restringido con `@IsIn` a una lista
  de columnas guardada en `constants/` del módulo (nunca un nombre de columna libre).
- Respuesta: `PaginatedResponseDto<Item>` (`{ items, total, page, limit }`), documentada con
  `@ApiPaginatedResponse(Item)`.
- Repositorio: `findPage()` con un `order` que termina en `id`, para que los valores iguales no cambien de lugar entre
  páginas. Una búsqueda de texto escapa `%`, `_` y `\` antes de `ILike`.

`GET /user/list-users` es la referencia (`ListUsersQueryDto`, `UserRepository.findPageWithRole`). Los catálogos
pequeños que la interfaz siempre necesita completos (roles, acciones, módulos, permisos) no se paginan.

## Agregar una entidad

1. Crea `src/src/repositories/<nombre>/` con la estructura mostrada arriba.
2. Entity: `extends BaseEntity` con tipos de `@Column` explícitos (`varchar` con `length`, `int`, `boolean`...).
3. DTOs, repositorio (`extends BaseRepository<Entity, EntityDto>`), service, controller y módulo. El controller usa `@UseGuards(AuthGuard('jwt'))` y `@ApiBearerAuth('access-token')`, salvo que la ruta sea pública a propósito.
4. Las rutas van en `constants/<nombre>.endpoints.json` (`CONTROLLER_PATH` y claves en `UPPER_SNAKE`). Los resúmenes de Swagger van en `documentation/api-operation.ts`, usados con `@ApiSwaggerResponse(API_OPERATION.X, API_ERRORS.X)`; `documentation/api-errors.ts` lista los errores del catálogo que puede devolver cada endpoint, y Swagger muestra sus códigos con un ejemplo por idioma.
5. Registra el módulo en `app.module.ts`. Las entities se descubren con el glob `repositories/**/entities/*.entity.ts`, por lo que no se registran a mano.
6. Crea la migración (ver abajo) y agrega tests para la lógica nueva.
7. Los imports se agrupan con comentarios (`// libraries`, `// services`, `// dto`, ...) y todo identificador nuevo debe pasar `cspell`.

## Base de datos

- Las **migraciones** cambian el esquema. Créalas con el CLI, nunca a mano:

  ```bash
  cd src
  bun typeorm migration:create src/infrastructure/database/migrations/<Nombre>
  ```

  Implementa `up()` y `down()` y verifica ejecutar, revertir y ejecutar de nuevo (`make migration` y `make revert`). Una migración se puede editar mientras no se haya subido; después, crea una nueva.

- Los **seeders** cargan los datos iniciales por ambiente desde `infrastructure/database/seeds/`: un `*.{local,qa,prod}.data.ts` por ambiente y un runner, elegidos por `APP_ENV` en `seeds/run.ts`. Deben ser idempotentes. Tras una ejecución exitosa, `run.ts` pone la bandera `SEEDERS_ACTIVE` (tabla `system_constants`) en `false`, y los siguientes arranques los saltan. Si una ejecución falla, la bandera no cambia y se reintenta. Para ejecutarlos de nuevo, pon `status = true` en esa clave.

- **Primer admin y la bandera del catálogo.** El catálogo (módulos, acciones, permisos, roles) lo siembra su propio runner, controlado por la bandera `CATALOG_SEEDERS_ACTIVE` en `system_constants` (mismas reglas que `SEEDERS_ACTIVE`: queda en `false` tras una ejecución exitosa, `status = true` para repetirla; agregar datos al catálogo exige reactivar la bandera). `POST /user/create-user` exige un admin existente, así que el primer `admin` solo puede venir de un seeder: si ambas banderas se desactivan antes de que los seeders corran en un ambiente, la API no tiene forma de crearlo. `qa` y `production` no siembran usuarios, por lo que cada despliegue debe crear su primer admin a propósito (un seeder propio o SQL).

- El entrypoint del contenedor (`scripts/docker-entrypoint.sh`) ejecuta las migraciones y luego los seeders antes de iniciar la app. En `local` usa `ts-node` sobre `src/`; en el resto usa el `dist/` compilado.

## Probes de salud

`GET /api/v1/health` (liveness) responde mientras el proceso está vivo y no toca ninguna dependencia. `GET /api/v1/ready` (readiness) ejecuta `SELECT 1` contra la base de datos y `PING` contra Redis (1 s cada uno) y reporta ambos en el cuerpo (`{ "status": "ready", "database": "up", "redis": "up" }`); si alguno falla responde `503` con `{ "status": "unavailable", "database": "up", "redis": "down" }` (cada campo dice cuál). Ninguno requiere autenticación ni expone detalles internos en su cuerpo.

## Modo mantenimiento

Un guard global (`core/maintenance/`) cierra toda la API con `503`, código de error `MAINTENANCE-001` y la cabecera `Retry-After` mientras la fila `MAINTENANCE_MODE` de `system_constants` tenga `status = true`. No hay endpoint: quien opera cambia la fila en la base de datos, sin desplegar, y cada instancia lo ve en menos de 10 segundos (caché en memoria). `value` es el `Retry-After` en segundos (de 1 a 86400; vacío o inválido significa 300). Sin fila, la API está abierta. Ojo: es el significado contrario de `SEEDERS_ACTIVE`, donde `status = false` es lo que detiene los seeders.

```sql
-- ACTIVAR
INSERT INTO system_constants ("key", "name", "description", "value", "status")
VALUES ('MAINTENANCE_MODE', 'MAINTENANCE_MODE', 'Maintenance mode: status = true closes the API with 503.', '300', true)
ON CONFLICT ("key") DO UPDATE SET "status" = true, "value" = EXCLUDED."value";

-- DESACTIVAR
UPDATE system_constants SET "status" = false WHERE "key" = 'MAINTENANCE_MODE';
```

- `/health` y `/ready` siguen respondiendo (`@SkipMaintenance()`), así el orquestador no reinicia un contenedor sano. Añade el decorador a cualquier otra ruta que deba seguir abierta.
- Para probar con el modo activo, envía la cabecera `maintenance-bypass: <MAINTENANCE_BYPASS_SECRET>` (variable opcional, 32+ caracteres; vacía desactiva el bypass).
- Si no se puede leer la base de datos, el guard conserva el último valor conocido, o deja pasar si no tiene ninguno.
- Límite: el guard solo responde mientras el proceso está arriba. Mientras el contenedor se reinicia o el entrypoint corre las migraciones, responde el proxy o el orquestador; cubrir esa ventana requiere una página en el borde.

**Apagado ordenado.** `main.ts` activa los shutdown hooks de Nest y `ShutdownService` los ejecuta con SIGTERM/SIGINT:
`/ready` responde `503` con `{ "status": "shutting-down" }` de inmediato (`/health` sigue en `200`), la app espera
`SHUTDOWN_DRAIN_DELAY_MS` (5 s) para que el proxy deje de enviarle tráfico, el servidor se cierra dejando terminar las
peticiones en curso, y luego los workers esperan el correo que estén enviando y se cierran, seguidos de Redis y el pool de TypeORM. Si todo tarda más de `SHUTDOWN_TIMEOUT_MS` (25 s) el proceso sale con
código 1. El `stop_grace_period` de `compose.yaml` (30 s) queda por encima de ese límite, y el entrypoint hace `exec`
de node para que la señal le llegue.

## Redis, colas y caché

Redis es un servicio obligatorio (`REDIS_URL`; la app no arranca sin él; `compose.local.yaml` lo corre como `base_redis`,
`rediss://` para TLS en otros ambientes). Proveedor, persistencia y respaldos por ambiente son responsabilidad de cada despliegue. Sirve
para dos cosas:

- **Cola de correos (BullMQ).** Los correos transaccionales (el código de verificación, el de bienvenida) se encolan con
  `EmailQueueService.enqueue(template, to, params)` y los envía `EmailProcessor`, un worker en el mismo proceso (un segundo
  contenedor con la misma imagen puede correrlo aparte si un proyecto tiene trabajos pesados). La petición nunca espera a
  React Email ni al servidor SMTP. Un envío fallido se reintenta 5 veces con backoff exponencial (`EMAIL_BACKOFF_DELAY_MS`,
  2 s al inicio); tras el último intento el job queda 7 días en Redis y se registra un error. Los jobs completados se
  eliminan de inmediato, porque llevaban un código; un job de código lleva además su vencimiento y se omite si corre tarde.
  El nombre del job es la clave de la plantilla: el código nunca aparece en un nombre, un id ni un log. Si Redis no responde
  al encolar, la petición responde igual y se registra el error (el correo se pierde, como antes de la cola cuando el proceso
  moría). Un correo nuevo se encola igual, nunca se envía en línea.
- **Caché de permisos.** `PermissionsResolverService` cachea las claves de permisos efectivos de cada usuario
  (`permissions:user:<id>`, `PERMISSIONS_CACHE_TTL_SECONDS`, 5 minutos). Redis caído equivale a un fallo de caché: los permisos
  salen de PostgreSQL y nada falla. Toda escritura que pueda cambiar lo que un usuario puede hacer invalida después de su
  commit mediante `PermissionsCacheService`: los permisos de un rol (los usuarios de ese rol), los overrides o el rol de un
  usuario (ese usuario), y actualizar, quitar o reactivar un workspace, acción o permiso (todos). **Una escritura nueva que
  toque roles, overrides o el catálogo debe llamarlo también**, con un test de que la siguiente petición ve el cambio. Los
  seeders limpian las claves al correr; una migración que edita el catálogo no lo hace (las entradas expiran solas). La
  invalidación por rol recorre las claves (`SCAN`): sirve para decenas de usuarios; a escala conviene guardar un set de ids de
  usuario por rol. Si Redis no responde en el momento de una escritura, una entrada vieja vive como máximo hasta el TTL.

La suite de integración corre contra un Redis real en el índice 15 (`TEST_REDIS_URL` debe terminar en `/15`) y solo vacía
ese índice.

## Archivos y foto de perfil

Las subidas pasan por `FileService` (`repositories/file/`) y un driver `FileStorage` (`common/storage/`, `S3_BUCKET`/`S3_REGION`: un
bucket de Amazon S3). Reglas válidas para toda subida:

- El tipo se detecta por los **primeros bytes** (`file-signatures.ts`: png, jpeg, webp, gif, pdf); el `Content-Type` declarado y la
  extensión se ignoran, y nunca se acepta HTML ni SVG. El objeto se guarda bajo una **clave generada** (`<propósito>/<aaaa>/<mm>/<uuid>.<ext>`),
  nunca bajo el nombre del cliente, y las claves nunca se construyen con datos del usuario.
- Multer limita el tamaño (`FILE_MAX_BYTES`, 10 MB por defecto) y una ruta puede reducirlo, nunca ampliarlo. Un archivo demasiado grande es
  un `413` (`FILE-001`); un tipo no permitido, un `415` (`FILE-002`).
- `POST /file/upload` es `@Idempotent()`; su huella incluye el SHA-256 del archivo, así que la misma clave con otro archivo es un `422`.
  `GET /file/:id` devuelve los metadatos y una `url` (la ruta de la API que entrega el archivo; el bucket es privado); el dueño o
  `FILES_ADMINISTRATION.MANAGE` puede leerlo o borrarlo; borrar es un borrado lógico y el job nocturno elimina objeto y fila a los 30 días.
- **Propósito.** Todo archivo tiene un `purpose` (`common/constants/global/file-purposes.json`: `general`, `avatar`; un proyecto agrega los suyos). La columna `file.purpose` es la fuente de verdad (indexada junto con el dueño). `StoreFileInput.purpose` es obligatorio y lo elige solo el código que llama a `FileService.store`: `POST /file/upload` guarda `general`, `PUT /user-avatar/me` guarda `avatar`, y las rutas de subida no aceptan ningún campo de formulario (`fields: 0`), así que un cliente nunca puede elegirlo. Un propósito desconocido es un error de programación y lanza antes de escribir nada. Reducir tamaño y tipos sigue en quien llama (`AVATAR_MAX_BYTES`, `AVATAR_ALLOWED_MIME`). `purpose` no forma parte de la respuesta de metadatos del archivo.
- **Prefijo de la clave.** Los objetos nuevos se guardan bajo `<propósito>/...` para poder explorar el bucket y darle reglas de ciclo de vida o IAM por tipo. Los objetos guardados antes de que existieran los propósitos conservan su clave `<aaaa>/<mm>/<uuid>.<ext>` y nunca se mueven: el bucket queda mezclado hasta que las fotos viejas expiren. Nada interpreta el prefijo: lecturas, borrado lógico y la purga nocturna usan el `storageKey` de la fila ([ADR 0008](./adr/0008-file-purpose-is-a-column.es.md)).
- **Archivos gestionados.** `DELETE /file/:id` responde `409` (`FILE-005`) para un archivo cuyo propósito gestiona otro flujo (`avatar`), tanto al dueño como a `FILES_ADMINISTRATION.MANAGE`; se elimina por `/user-avatar`, que además limpia `users.avatarFileId`.
- La columna `file.driver` registra qué driver guarda cada objeto (`s3`). Las credenciales nunca son variables de este proyecto: salen de la cadena por defecto de AWS. Las suites reemplazan el almacenamiento por un doble en memoria (`testing/in-memory-file-storage.ts`), así que nunca llegan a AWS.

**Foto de perfil** (`core/user-avatar/`): la foto es un `file` del usuario y `users.avatarFileId` apunta a él. `PUT`/`DELETE
/user-avatar/me` la reemplazan o la quitan (5 MB, png/jpeg/webp/gif; el archivo anterior se borra lógicamente en la misma transacción, y un
cambio fallido elimina el objeto nuevo). `GET /user-avatar/:userId` la entrega al propio usuario y a `USERS_ADMINISTRATION.VIEW`;
`DELETE /user-avatar/:userId` (moderación) exige `USERS_ADMINISTRATION.EDIT`. Las respuestas llevan `avatarFileId`, nunca datos del almacenamiento.

## Configuración y logs

- La configuración viene de variables de entorno leídas con `EnvironmentService`, que solo lee `process.env`; consulta la tabla del [README](../README.es.md#configuración). La app no carga archivos `.env` por sí misma: Docker inyecta las variables (`env_file` en los archivos compose).
- Winston escribe archivos de log y consola en `local`. En cualquier otro ambiente los logs salen por stdout en JSON, porque el contenedor de producción tiene el sistema de archivos de solo lectura. Winston es también el logger de Nest, así que todo `new Logger(X.name)` comparte el mismo formato.
- **`env_file` y `docker compose restart`**: Compose solo vuelve a leer `env_file` cuando se crea el contenedor, no al hacer `restart`. Después de cambiar `src/.env.local` (por ejemplo `CORS_ORIGINS`), usa `docker compose -f compose.local.yaml up -d --force-recreate base_backend`, no `restart base_backend` — este último mantiene el entorno anterior.

### Trazabilidad

- **`x-request-id`**: `RequestContextMiddleware` (primer middleware en `main.ts`) reutiliza el `x-request-id` entrante o genera un UUID, lo guarda en un `AsyncLocalStorage` (`common/context/request-context.ts`) y lo devuelve en el header de la respuesta. Cada línea de log lleva `requestId` (y `userId` una vez autenticado el usuario), de modo que todos los logs y las filas de `log` y `log_error` de una petición se unen por ese id. Las respuestas de error también incluyen `requestId` en el body.
- **Log de acceso**: una línea por petición (`METHOD url status duración`), con nivel según el status (5xx error, 4xx warn). Nunca se registran headers ni body ahí.
- **`log_error`** (`repositories/logs-error`): `GlobalExceptionFilter` guarda cada excepción con stack, status, `errorCode` (el `code` de la entrada del catálogo de la `AppException`), el mensaje siempre en inglés y la petición redactada. Los errores inesperados responden `Internal server error`; el detalle queda en la tabla. Persistir nunca lanza ni retrasa la respuesta.
- **`log`** (`repositories/log`): auditoría de los handlers marcados con `@Audit({ action, module })`, tanto en éxito como en fallo, con body redactado y el actor (id de usuario, o el email enmascarado en rutas públicas; el segundo paso del login `POST /authentication/mfa` registra el id de usuario de su desafío válido, nunca el código ni el token).
- **Redacción** (`common/utils/redact.ts`): claves como `password`, `token`, `authorization`, `secret`, `cookie`, `credential-*` y `code` se enmascaran, y los valores largos se truncan, antes de persistir nada.
- **Lectura de los logs**: no hay endpoints HTTP; se consultan directamente las tablas `log` y `log_error` (p. ej. `SELECT * FROM log_error WHERE "requestId" = '<x-request-id>'`).
- **Retención**: no está automatizada. Ambas tablas crecen sin límite hasta que se añada un job de limpieza.

## Observabilidad

El trazado y el reporte de errores están **apagados salvo que se configuren** ([ADR 0006](./adr/0006-observability-off-unless-configured.es.md)).

- **Orden de arranque**: `src/instrumentation.ts` es el primer import de `main.ts`. Las instrumentaciones de OpenTelemetry parchean `express` y `pg` cuando esos módulos se cargan, así que el trazado debe arrancar antes de que la aplicación los importe; con CommonJS no hace falta cambiar el comando de arranque (`node dist/main`).
- **Trazado** (`common/observability/tracing.ts`, `startTracing`): con `OTEL_EXPORTER_OTLP_ENDPOINT` definida arranca un `NodeSDK` solo con las instrumentaciones `http`, `express` y `pg` y el exportador OTLP/HTTP (añade `/v1/traces` a la URL base). Sin definir, retorna sin crear nada. El muestreador es `ParentBased(TraceIdRatio)` con `OTEL_TRACES_SAMPLER_ARG` (por defecto `0.1`, `1` en `local`): una petición que llega con un padre muestreado conserva la decisión del padre. `OTEL_SERVICE_NAME` vale `base-nestjs-ts` por defecto.
- **Apagado**: `ShutdownService.onApplicationShutdown` vacía los spans pendientes y la cola de Sentry cuando el servidor HTTP ya drenó; un vaciado que falla se registra y nunca bloquea el apagado, y el plazo máximo del apagado sigue vigente.
- **Logs**: el formato de Winston que añade `requestId` añade también `traceId` y `spanId` del span activo, de modo que una línea de log, una fila de `log_error` y una traza de la misma petición se unen por esos ids. Con el trazado apagado los dos campos no aparecen.
- **Sentry** (`common/observability/sentry.ts`, `@sentry/nestjs`): se inicializa en `instrumentation.ts` solo si hay `SENTRY_DSN`, y solo para errores. No instala ninguna integración por defecto y el SDK no registra su propio proveedor de trazas, así que nunca instrumenta `http` o `express` por segunda vez junto a OpenTelemetry. `GlobalExceptionFilter` llama a `captureServerError` para status 500 o más (nunca para los 4xx del catálogo, y no se usa el `SentryGlobalFilter` genérico), con la etiqueta `requestId` y el id del usuario. `beforeSend` (`scrubSentryEvent`) elimina el cuerpo, las cabeceras, las cookies y el query string, conserva método y ruta, reduce el usuario a su id y enmascara `extra` y `contexts` con `redact()`.
- **Tests**: `tracing.integration.spec.ts` hace una petición sobre la base real y lee los spans HTTP y `pg` de un exportador en memoria (el parcheo funciona dentro de vitest, no hace falta un proceso hijo); `sentry.spec.ts` comprueba el evento (etiquetas, usuario, nada de la petición), que los 4xx no se envían y que OpenTelemetry y Sentry conviven en el mismo proceso.

## Manejo de errores

- **Código y mensaje van separados.** Cada entrada de `constants/*.errors.json` es `{ "code": "USER-001", "messages": { "en": "...", "es": "..." } }`. Los servicios lanzan `new AppException(ERRORS.X, HttpStatus.CONFLICT)` (`common/exceptions/app.exception.ts`); `GlobalExceptionFilter` lee el código directamente, sin analizar el texto.
- **Respuesta**: `{ statusCode, errorCode, message, requestId, timestamp }`. `errorCode` es el contrato estable con el que decide el cliente; `message` es texto para personas.
- **Idioma**: `RequestContextMiddleware` lee `Accept-Language` y guarda el `locale` en el contexto de la petición. `message` lo usa; un idioma no soportado cae en `en`. `log_error.message` siempre va en inglés.
- **Agregar un idioma**: añadirlo a `SUPPORTED_LOCALES` (`common/constants/global/locale.constants.ts`) y una clave por entrada en cada catálogo. `common/constants/error-catalog.spec.ts` falla si falta un idioma o se repite un código.
- **Motor de traducción**: `ErrorMessageService` es el único lugar que convierte una entrada en texto, así que se puede reemplazar por una librería como `nestjs-i18n` sin tocar los puntos donde se lanzan los errores.
- **Aún sin cubrir**: los mensajes de `ValidationPipe` (class-validator) y las excepciones lanzadas sin entrada de catálogo (`jwt.strategy`, `argon2`, `json-web-token`, `nodemailer`, `health`) conservan su texto en inglés y no llevan `errorCode`.

## Autenticación y seguridad de la sesión

Sigue la API2 de la política de seguridad de la wiki.

- **Access token**: JWT firmado y verificado con un **algoritmo fijo** (`HS256`; se rechazan `alg=none` y cualquier otro algoritmo) y una vida de máximo **15 minutos** (`JWT_ACCESS_EXPIRES_IN_SECONDS`, nunca por encima de 900). La verificación aplica también `maxAge`, así que los tokens antiguos sin `exp` dejan de funcionar. Su contenido es `{ id, amr }`, donde `amr` es `pwd` (contraseña), `otp` (código de verificación) o `refresh`. `SECRET_KEY` debe tener al menos 32 caracteres o la app no arranca.
- **Refresh token**: valor aleatorio opaco (256 bits) que se entrega en el login y en el código de verificación. Solo se guarda su hash SHA-256 (`refresh_token`). `POST /authentication/refresh` lo **rota**: cada token sirve una vez y se responde con uno nuevo de la misma familia. Su vida es **absoluta**: empieza en el login (`REFRESH_TOKEN_TTL_SECONDS`, por defecto 7 días) y las rotaciones heredan el mismo vencimiento, así que una sesión siempre termina. Presentar un token ya usado revoca toda la familia. `logout`, un cambio de contraseña y un usuario deshabilitado también revocan los tokens.
- **Contraseñas**: `argon2id` con parámetros explícitos (`common/constants/services/argon2.constants.ts`: 64 MiB, 3 pasadas, 1 carril). Un hash hecho con parámetros más débiles se actualiza en el siguiente login correcto. El login gasta el mismo trabajo de hashing con correos desconocidos, así el tiempo no revela qué cuentas existen, y responde siempre `false` en ambos casos.
- **Rate limit** (`@nestjs/throttler`, en memoria por contenedor): cada ruta admite 100 peticiones por minuto por IP. Las rutas de auth son más estrictas (`THROTTLE` en `common/constants/global/throttle.constants.ts`): un límite `default` por IP y un límite `account` por IP más la cuenta objetivo (correo o `credential-identifier`, con hash). Una petición bloqueada responde `429` con `GLOBAL-003`. Configura `TRUST_PROXY_HOPS` detrás de un proxy inverso; si no, todos los clientes parecen el proxy.
- **Endurecimiento HTTP** (`common/config/http-security.config.ts`, API8 y API4), aplicado por `main.ts` y por la app de pruebas: cabeceras de seguridad de un middleware propio (HSTS, `nosniff`, `Referrer-Policy` y una CSP que prohíbe todo en la API; la página de Scalar `/api/v1/documentation` se sirve sin CSP porque necesita sus propios scripts), CORS limitado a los orígenes de `CORS_ORIGINS` (ninguno si está vacío), cuerpos de petición de hasta `1mb` (`413` por encima) y timeouts del servidor (`requestTimeout` 10 s, `headersTimeout` 10 s, `keepAliveTimeout` 5 s). Los errores de body-parser (cuerpo grande, JSON mal formado) responden su propio `4xx`, nunca `500`.
- **Bloqueo de cuenta** (`repositories/user/services/login-lockout.service.ts`): 5 logins fallidos bloquean la cuenta 3 minutos; cada nuevo bloqueo duplica el tiempo hasta 4 veces, y un login correcto lo limpia. La respuesta bloqueada es `429` con `Retry-After`.
- **Códigos de verificación**: generados con `crypto.randomInt`, válidos 10 minutos, destruidos tras 5 intentos fallidos, y solo el último de cada usuario es válido.
- **Recuperación de contraseña**: `recover-password` está protegido: necesita el access token que devuelve `verification-code` (`amr=otp`, emitido hace menos de 5 minutos), y la cuenta es la del token, nunca un id enviado por el cliente. `change-password` también toma la cuenta del token.

## Identidades y verificación en dos pasos

- **Identidades** (`repositories/user-identity/`, tabla `user_identity`): una fila por cada forma en que una cuenta puede iniciar sesión (`provider`, `providerUserId`), única por `(provider, providerUserId)` y por `(userId, provider)`. La migración creó una identidad `password` por usuario (también los borrados lógicamente) y `UserService.createForAdmin` y el seeder de usuarios la crean para las cuentas nuevas. El login sigue leyendo `users.password`; la tabla es para los proveedores que agregue un proyecto ([receta de login social](./social-login.es.md)). Las claves de proveedor viven en `common/constants/global/identity-providers.json`.
- **Interruptor**: `MFA_ENABLED` (por defecto `false`) activa el segundo factor. `MFA_ENCRYPTION_KEY` (32 bytes, base64) es obligatoria cuando está activo y la app se niega a arrancar sin ella; `MFA_ISSUER` es la etiqueta en la app autenticadora. Con el interruptor apagado nada cambia, ni siquiera para cuentas inscritas antes (el log de arranque lo dice), y las rutas `/mfa/*` responden `404`.
- **TOTP** (`common/service/totp.service.ts`, librería `otpauth`): SHA-1, 6 dígitos, 30 s, un paso de desfase hacia cada lado, y un código cuyo paso no sea mayor al último aceptado (`user_mfa.lastUsedStep`) es una repetición. El secreto se cifra en reposo con AES-256-GCM (`common/service/secret-cipher.service.ts`, `v1:<iv>:<tag>:<data>`). 10 códigos de recuperación (`XXXXX-XXXXX`, 50 bits) son hashes Argon2 en `mfa_recovery_code`, se muestran una vez, se gastan al usarse y se reemplazan como conjunto al regenerarlos. Junto a cada hash está `lookupHash`, un HMAC-SHA-256 hexadecimal del código normalizado con una clave derivada por HKDF de `MFA_ENCRYPTION_KEY` (`SecretCipherService.keyedHash`, sin variable nueva): localiza la única fila candidata, así que un código desconocido no cuesta trabajo de Argon2, uno correcto cuesta exactamente uno, y el tiempo ya no revela cuántos códigos quedan. Rotar `MFA_ENCRYPTION_KEY` invalida los `lookupHash` junto con los secretos.
- **La compuerta**: tras un primer factor válido, `login` y `verification-code` responden `{ mfaRequired: true, challengeToken, expiresInSeconds: 300 }` en lugar de una sesión (sin refresh token, sin reiniciar el bloqueo). El desafío es opaco, vive en Redis bajo su SHA-256 (`core/mfa/mfa-challenge.service.ts`), es de un solo uso, 5 códigos errados lo matan y recuerda si el primer factor fue `pwd` u `otp`, de modo que un usuario inscrito aún puede recuperar su contraseña (código por correo, segundo factor, `recover-password` con la sesión `otp`). `POST /authentication/mfa` `{ challengeToken, code }` (TOTP o código de recuperación) responde la sesión, `false` si el código es incorrecto (cuenta para el bloqueo del login) y `401 AUTH-005` si el desafío es desconocido, expiró o ya se usó. El throttler `account` usa ahí el token del desafío como llave.
- **Gestión** (`core/mfa/`, todas responden `404` con el interruptor apagado y se niegan a una cuenta con contraseña temporal): `GET /mfa/status`, `POST /mfa/setup` (contraseña actual en `credential-auth`, se comprueba antes del `409`; una incorrecta es `AUTH-008` y cuenta para el bloqueo de inicio de sesión, sin la cabecera es `GLOBAL-001`; secreto y URI `otpauth://`, se muestran una vez), `POST /mfa/confirm` (sin contraseña; códigos de recuperación, se muestran una vez), `POST /mfa/disable` y `POST /mfa/recovery-codes` (contraseña actual en `credential-auth` más un código; el código se inspecciona siempre pero solo se gasta si la contraseña también es correcta, así que un código correcto con contraseña incorrecta no quema ni el paso TOTP ni un código de recuperación). Desactivar revoca todos los refresh tokens. Errores `AUTH-005` a `AUTH-008`. Las respuestas que llevan un secreto son `@Idempotent({ redact })`: una repetición responde `null` en esos campos y el almacén nunca los guarda.
- **No incluido**: un reinicio por administrador (quien pierde dispositivo y códigos de recuperación queda fuera hasta que un proyecto lo agregue) ni ningún proveedor social real. Por qué el desafío es opaco y la clave separada: [ADR 0007](./adr/0007-mfa-challenge-opaque-and-stored.es.md). Una vía de login agregada después debe pasar por la misma compuerta.

## Instantánea del contrato de la API

`docs/openapi.json` es el documento OpenAPI de la app en ejecución, versionado para que un cambio de contrato se vea en el diff y el frontend valide sus mocks contra él. `src/infrastructure/documentation/openapi.integration.spec.ts` construye el documento y falla con una lista legible de diferencias cuando ya no coincide; tras un cambio intencional corre `bun run openapi:update` (desde `src/`) y commitea el archivo.

## Errores de validación

Una petición que falla la validación responde `400` con `errorCode: "VALIDATION-001"`, un `message` del catálogo y una
entrada en `details` por cada restricción incumplida: `{ field, constraint, message }`. `field` es la ruta con puntos
(`overrides.0.effect`), `constraint` el nombre de class-validator (`isEmail`, `whitelistValidation` para una propiedad
desconocida) y `message` sale de `common/constants/global/validation-messages.json` en el idioma de
`Accept-Language`. Una restricción que no esté en ese catálogo conserva el texto en inglés de class-validator, así que
agrégala ahí cuando un DTO empiece a usar un decorador nuevo. El valor enviado nunca se devuelve.

## Borrado lógico

`BaseEntity.deletedAt` (`@DeleteDateColumn`) está en todas las tablas. `BaseRepository.softDelete()` lo establece y los
`find*` de TypeORM (y `findPage()`) saltan esas filas desde entonces; `restore()` lo limpia y `withDeleted: true` las
muestra. Significa _borrado para todos_: `isActive`/`isState` siguen significando _deshabilitado_ (se listan para los
admins). Un usuario con borrado lógico no puede iniciar sesión, renovarla ni usar un token. Las columnas únicas siguen
siendo únicas incluyendo las filas borradas (un proyecto que necesite reutilizar un correo agrega un índice único
parcial). El SQL directo (`dataSource.query`) no filtra `deletedAt`: agrega la condición a mano.

## Tareas programadas

`@nestjs/schedule` ejecuta `core/cleanup/CleanupTasks` todos los días a las 03:00 (zona horaria del servidor, `TZ`).
Borra los tokens de refresco vencidos o revocados hace más de 7 días, los códigos vencidos hace más de 1 día y las
claves de idempotencia vencidas (plazos en `common/constants/global/cleanup.constants.ts`). Todas las réplicas
disparan el cron, pero un candado de PostgreSQL deja correr solo a una; las demás registran "skipped". Un fallo se
registra y nunca tumba el proceso.

## Crear y eliminar usuarios

Un administrador crea usuarios con `POST /user/create-user` (`USERS_ADMINISTRATION.CREATE`), servido por `core/user-administration/`
porque combina el usuario, el rol, los refresh tokens y la caché de permisos. El cuerpo es `{ name, nickName, email, roleId }` y la
respuesta `{ id }`: sin contraseña. La cuenta nace pendiente (`mustChangePassword = true`) con una contraseña aleatoria que nadie
conoce (solo se guarda su hash Argon2), y el correo de bienvenida lleva un **enlace de activación** (`core/account-activation/`):
`APP_PUBLIC_URL/activate?token=…`, donde el token son 32 bytes aleatorios, guardados en Redis solo como su SHA-256 durante 48 horas y
de un solo uso (`GETDEL`). Emitir uno nuevo anula el anterior en el mismo script Lua. La persona abre el enlace, la página pública elige
la contraseña y llama a `POST /authentication/activate` (token en el cuerpo, contraseña en `credential-auth`, de 10 a 128 caracteres). Responde `{ email }` y la página inicia sesión de inmediato por el login normal con ese correo y la contraseña recién elegida.
Cualquier problema con el token (desconocido, vencido, usado, revocado, cuenta eliminada) responde el mismo `400 ACTIVATION-001`.

El administrador tiene dos respaldos, ambos solo para cuentas pendientes (`409 ACTIVATION-002` en caso contrario, para que no sirvan
para tomar una cuenta activa) y solo si quien actúa tiene todos los permisos efectivos de la cuenta destino o
`PERMISSIONS_ADMINISTRATION.MANAGE` (`403 USER-007` en caso contrario, para que un administrador pendiente no pueda ser
tomado por quien solo puede crear usuarios): `POST /user/:id/resend-activation` (enlace nuevo, el anterior deja de servir) y
`POST /user/:id/temporary-password` (contraseña de 16 caracteres de `crypto.randomInt`, una de cada clase, sin caracteres que se
confunden). Esta última es el único lugar donde existe: nunca se envía por correo, ni se registra ni se audita, la respuesta lleva
`Cache-Control: no-store`, `@Idempotent({ redact: ['temporaryPassword'] })` guarda la respuesta con ese campo en null, y anula el
enlace pendiente y cierra las sesiones de la cuenta. Si Redis está caído al crear la cuenta, la creación igual funciona y el
administrador reenvía.

La asignación de rol evita la escalada de privilegios: solo quien tiene `PERMISSIONS_ADMINISTRATION.MANAGE` puede asignar cualquier rol; los demás solo un rol cuyos permisos estén todos entre los suyos efectivos, si no `403 USER-007` (se comprueba después de `400 invalidRoleId` y la respuesta nunca lista los permisos del rol).

La cuenta nace con `users.mustChangePassword = true`. El login responde la bandera junto a los tokens, y
`PasswordChangeRequiredInterceptor` (un interceptor global, porque los guards globales corren antes de `AuthGuard('jwt')` y aún no
ven al usuario) responde `403 GLOBAL-005` en toda ruta autenticada que no esté marcada con `@AllowPendingPasswordChange()`:
`user/me`, `change-password`, `recover-password`, `logout` y `validate-session`. Elegir una contraseña (`change-password`,
`recover-password`) limpia la bandera con `UserService.setChosenPassword`; el rehash transparente del login usa `updatePassword` y
nunca lo hace.

`DELETE /user/:id` (`USERS_ADMINISTRATION.DELETE`) es un borrado lógico. Rechaza tu propia cuenta (`USER-005`) y al último
administrador activo (`USER-006`): los administradores activos se leen `FOR UPDATE` dentro de la transacción del borrado, así que dos
borrados simultáneos de los dos últimos no pueden pasar ambos. Tras el commit se revocan los refresh tokens y se invalida la caché de
permisos; el access token deja de funcionar al instante porque `find*` omite las filas borradas lógicamente. Un usuario eliminado
libera su correo y apodo (ambos son únicos solo entre las cuentas no borradas, migración
`UniqueOnlyAmongActiveUsers`); restaurar no está expuesto, así que nada puede chocar.

## Idempotencia

`@Idempotent()` en una ruta que cambia estado y está tras autenticación (la usan la creación de usuarios y los dos
cambios de contraseña) hace seguro un reintento. El cliente envía `Idempotency-Key: <uuid>`: la primera llamada corre y
su respuesta se guarda 24 horas en `idempotency_key`, acotada a la cuenta; la misma clave con el mismo cuerpo devuelve
esa respuesta sin ejecutar el handler; un cuerpo distinto responde `422 IDEMPOTENCY-001`; la misma clave mientras la
primera llamada sigue corriendo responde `409 IDEMPOTENCY-002`; una clave que no es UUID responde
`400 IDEMPOTENCY-003`. Si el handler falla, la clave se libera. Un intento nuevo con datos distintos necesita una clave
nueva. Solo se hashea el cuerpo: las cabeceras de credenciales nunca se guardan, y la respuesta de una ruta
`@Idempotent()` no debe llevar secretos, salvo que el campo esté en `@Idempotent({ redact: [...] })`, que lo guarda en null. El interceptor habla con la interfaz `IDEMPOTENCY_STORE`
(`common/idempotency`). `IDEMPOTENCY_STORE_DRIVER` elige el almacén: `postgres` (por defecto, durable) o `redis` (`SET NX EX`,
Redis expira las claves por sí mismo, así que la purga nocturna no tiene nada que hacer). Con el driver de Redis, una falla
de Redis responde `503` en lugar de ejecutar la petición sin protección, y las claves se pierden si Redis pierde sus datos:
úsalo solo donde Redis sea persistente o repetir la petición sea inofensivo.

## Compresión

La app no comprime las respuestas: lo hace el proxy inverso que tiene delante (Caddy, el ingress), una sola vez para
todos los servicios. Comprimir también en Node gastaría CPU dos veces y chocaría con el manejo de `Content-Encoding`
del proxy. Un despliegue sin proxy agrega el middleware `compression` en `main.ts`, y no antes.

## Versionado de la API

La URL es `/api/<versión>/<controller>`. `applyApiVersioning` (`common/config/api-versioning.config.ts`, usado por
`main.ts` y la app de pruebas) fija el prefijo `api` y el versionado por URI de Nest con versión por defecto `1`: un
controller que no declara versión se sirve en `/api/v1`, y uno con `version: "2"` en `/api/v2`. Un cambio aditivo (un campo nuevo, una ruta nueva, un parámetro de
consulta opcional) mantiene `v1`. Un **cambio que rompe** (quitar o renombrar un campo, cambiar un tipo, un código de
estado o un parámetro obligatorio, como hizo el `GET /user/list-users` paginado) crea rutas `/api/v2` para el
controller afectado con el versionado por URI de Nest, y `v1` se mantiene hasta que sus consumidores migren:

```ts
@Controller({ path: "user", version: "2" })
export class UserV2Controller {}
```

Ambos controllers llaman al mismo service; solo cambia la forma de la respuesta, y el documento OpenAPI lista cada uno
en su propia ruta. Elimina `v1` cuando ningún cliente lo llame. La página de documentación sigue en
`/api/v1/documentation`: no es un controller, así que el versionado no la mueve. `api-versioning.integration.spec.ts`
muestra el patrón con un controller v1 y otro v2.

## Escalabilidad

- Las funcionalidades nuevas son carpetas nuevas bajo `repositories/` (una entidad) o `core/` (un flujo que combina entidades).
- Cada entidad queda encapsulada en su propio módulo, así que crecer no afecta al resto.
- Con más carga, los servicios pueden separarse en servicios independientes o usar colas para el trabajo asíncrono.

## Quality gate y niveles de riesgo

Todo cambio hecho con Claude Code se revisa en proporción a su riesgo. `.claude/scripts/risk-level.ts` calcula el nivel a partir de los archivos que cambiaron (el **máximo entre tamaño y sensibilidad**: tres archivos de autenticación son más riesgosos que diez documentos) y el hook `Stop` (`.claude/scripts/stop-gate.ts`) lo hace cumplir antes de que el turno pueda terminar. El hook nunca lanza un subagente: bloquea el turno e indica qué ejecutar.

| Nivel      | Cuándo                                                                                   | Checks automáticos                                                                                                   | Revisión                                        | Puntaje                   |
| ---------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ------------------------- |
| 0, trivial | No cambió ningún archivo de lógica (documentación, specs, constantes, herramientas)      | Solo los checks baratos sobre los archivos editados (`prettier`, `checkov`; `tsc` solo si cambió TypeScript)         | Ninguna                                         | No                        |
| 1, bajo    | De 1 a 3 archivos de lógica, nada sensible                                               | Los mismos, más que cada archivo de lógica tenga su spec y que pasen los specs unitarios tocados (sin base de datos) | Una sola pasada bloqueante, informativa         | No, sin rondas            |
| 2, medio   | Más de 3 archivos de lógica, un módulo o entidad nuevos, o un cambio en curso en `.sdd/` | Gate completo con las suites completas (unitarias e integración)                                                     | Un revisor nuevo por ronda                      | Sí, umbral 85, dos rondas |
| 3, alto    | Cualquier ruta sensible o una entidad con una columna sensible                           | Gate completo con las suites completas                                                                               | Un revisor adversarial nuevo por ronda (`opus`) | Sí, umbral 90, dos rondas |

Rutas sensibles: `core/authentication`, `core/mfa`, `core/permissions-*`, `repositories/user*`, `migrations/`, `common/storage`, `common/idempotency`, los archivos de Docker y compose, `mise.toml` y `.env*`. Una entidad también es nivel 3 si tiene un `@Exclude()` o una propiedad con nombre de contraseña, secreto, token, hash o documento nacional.

Un cambio puntuado (niveles 2 y 3) recibe 0-100: 60 puntos de los checks objetivos (`tsc`, `eslint`, `cspell`, `prettier`, `checkov`, las dos suites de tests, un spec para la lógica nueva) y 40 de la revisión (convenciones, arquitectura, seguridad, tests). Pasa en el umbral de su nivel sin ningún gate duro fallando. Siguen como máximo dos rondas de corrección y luego se escala al usuario; cada ronda queda en `.sdd/<slug>/quality.md` (`adhoc` si no hay un cambio SDD). El revisor es siempre un subagente nuevo, nunca quien escribió el código, y solo juzga los archivos del cambio.

Para cambiar un umbral, una ruta sensible, el modelo del revisor o el umbral de aprobación, edita `MAX_LOGIC_LOW`, `SENSITIVE`, `REVIEWER_MODEL` y `PASS_MARK` en `.claude/scripts/risk-level.ts`. Los pasos están en el skill `quality-gate` (`.claude/skills/quality-gate/SKILL.md`).

## Ventajas y desventajas

**Ventajas**: separación clara de responsabilidades, código más fácil de probar y mantener, modularidad que escala y adaptabilidad a cambios tecnológicos.

**Desventajas**: curva de aprendizaje mayor, puede parecer excesiva para proyectos muy pequeños y más archivos y estructura.
