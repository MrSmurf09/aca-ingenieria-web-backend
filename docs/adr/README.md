# Architecture decision records

> 🇬🇧 **English** · [🇪🇸 Español](./README.es.md)

An ADR records one decision whose reason a newcomer would not see in the code. Copy [`0000-template.md`](./0000-template.md), number it next (four digits, per repository) and add a row here. An accepted ADR is never edited except its status line: a changed decision is a new ADR that supersedes it (`superseded by NNNN`). Each ADR has an `.es.md` twin.

| #                                                     | Title                                                                        | Status   |
| ----------------------------------------------------- | ---------------------------------------------------------------------------- | -------- |
| [0001](./0001-modules-and-permissions-in-database.md) | Modules and permissions are created in the database                          | accepted |
| [0002](./0002-language-from-accept-language.md)       | The language travels in Accept-Language                                      | accepted |
| [0003](./0003-soft-delete-vs-is-active.md)            | Soft delete for deleted data, isActive for disabled                          | accepted |
| [0004](./0004-redis-shared-infrastructure.md)         | Redis is shared infrastructure                                               | accepted |
| [0005](./0005-idempotency-in-postgres-by-default.md)  | Idempotency keys stay in PostgreSQL by default                               | accepted |
| [0006](./0006-observability-off-unless-configured.md) | Observability is off unless configured                                       | accepted |
| [0007](./0007-mfa-challenge-opaque-and-stored.md)     | The MFA challenge is opaque and stored, secrets encrypted with their own key | accepted |
| [0008](./0008-file-purpose-is-a-column.md)            | File purpose is a column; the key prefix is informational                    | accepted |
