# ADR 0008: File purpose is a column; the key prefix is informational

> 🇬🇧 **English** · [🇪🇸 Español](./0008-file-purpose-is-a-column.es.md)

Status: accepted · Date: 2026-10-30

## Context

A stored file said who owns it, what it is (`mime`) and how big it is, but not what it is for: a profile photo was one only because `users.avatarFileId` pointed to it. Nothing could list "all avatars" without a join, the bucket was one flat `yyyy/mm/` tree, and the generic `DELETE /file/:id` could soft-delete the file a user still pointed to. The two obvious fixes pull in different directions: a key prefix helps the bucket (lifecycle, IAM, the console) but cannot be queried or applied to old objects, and a column is queryable but invisible to the bucket.

## Decision

`file.purpose` (a 32-character string, constants in `file-purposes.json`) is the only source of truth. New objects are also stored under `<purpose>/<yyyy>/<mm>/...`, derived from the validated purpose, for the bucket's sake only. Existing objects are never moved and no code parses the prefix: everything uses the row's `storageKey`. The purpose is required in `StoreFileInput`, set by the calling code and never by the client.

## Consequences

Filtering, the delete guard (`FILE-005`, `409`) and any later per-purpose retention are plain `WHERE` clauses. The bucket is mixed until old avatars age out, so an `avatar/` lifecycle rule does not cover legacy ones. The prefix is immutable: changing a purpose would need a copy. A new purpose is a line in the constants file, not a migration. A fork's own `store` callers fail to compile until they pass a purpose.

## Alternatives considered

A PostgreSQL `ENUM` or `CHECK`: heavier to change in a migration than a constants file, and the service validates anyway. Prefix only: not queryable, and legacy objects have none. Copying existing S3 objects to prefixed keys: a window with two copies and a failure mode per object, for no behavior gain. Letting the client send the purpose: it would decide where its file lives and which rules apply.

## Where to look

- `common/constants/global/file-purposes.json` and `file-purposes.constants.ts`, `common/storage/storage-key.ts`, `repositories/file/file.service.ts`
- `core/file/file.controller.ts` (`remove`), migration `AddPurposeToFile`, `docs/architecture.md` "Files and the profile photo"
