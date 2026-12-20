# Registros de decisiones de arquitectura

> [🇬🇧 English](./README.md) · 🇪🇸 **Español**

<!-- synced-with: docs/adr/README.md @ b3193fa85d69baf836826b71236278245dc15134 -->

Un ADR registra una decisión cuya razón alguien nuevo no vería en el código. Copia [`0000-template.es.md`](./0000-template.es.md), numera el siguiente (cuatro dígitos, por repositorio) y agrega una fila aquí. Un ADR aceptado nunca se edita salvo su línea de estado: una decisión que cambia es un ADR nuevo que lo reemplaza (`superseded by NNNN`). Cada ADR tiene su gemelo `.es.md`.

| #                                                        | Título                                                                           | Estado   |
| -------------------------------------------------------- | -------------------------------------------------------------------------------- | -------- |
| [0001](./0001-modules-and-permissions-in-database.es.md) | Módulos y permisos se crean en la base de datos                                  | aceptada |
| [0002](./0002-language-from-accept-language.es.md)       | El idioma viaja en Accept-Language                                               | aceptada |
| [0003](./0003-soft-delete-vs-is-active.es.md)            | Borrado lógico para lo eliminado, isActive para lo deshabilitado                 | aceptada |
| [0004](./0004-redis-shared-infrastructure.es.md)         | Redis es infraestructura compartida                                              | aceptada |
| [0005](./0005-idempotency-in-postgres-by-default.es.md)  | Claves de idempotencia en PostgreSQL por defecto                                 | aceptada |
| [0006](./0006-observability-off-unless-configured.es.md) | La observabilidad está apagada salvo que se configure                            | aceptada |
| [0007](./0007-mfa-challenge-opaque-and-stored.es.md)     | El desafío de MFA es opaco y guardado, los secretos cifrados con su propia clave | aceptada |
| [0008](./0008-file-purpose-is-a-column.es.md)            | El propósito de un archivo es una columna; el prefijo de la clave es informativo | aceptada |
