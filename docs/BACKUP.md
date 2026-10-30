# Byte database backup and restore

Byte's development database is Neon. The supported local backup flow uses
Prisma to export a consistent PostgreSQL data snapshot; it does not require
Docker or local PostgreSQL binaries.

## Current scope and limits

- `pnpm db:backup` is development-only and writes a JSON snapshot plus a
  replayable SQL data file under the gitignored `backups/pg/` directory.
- These files include account rows and password hashes because they are a
  complete application-data snapshot. Treat them as sensitive: do not commit,
  upload publicly, or send them in chat. The `backups/` directory is ignored
  by Git.
- `pnpm db:verify` checks the local JSON/SQL pair and row-count manifest. It
  does not contact a database and does not prove that a fresh server can be
  provisioned.
- `pnpm db:restore` replays the SQL into a temporary schema on the dedicated
  `byte_test` database in the Neon test project, compares every restored table
  count with the JSON manifest, then drops that temporary schema. It never
  writes to the development database or to the test project's existing
  `neondb` copy.
- The replay check validates exported application data against the current
  migrated test schema. It is not a full infrastructure recovery test: it
  does not recreate PostgreSQL roles, extensions, DDL drift, media files,
  provider settings, or a lost Neon project.
- This local workflow is not an independent off-site backup policy. Before
  launch, configure provider recovery and a separately stored, encrypted
  backup with a tested restore procedure and alerting.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm db:backup` | Validate the allowlisted Neon development target, then create a consistent JSON + SQL data snapshot. Keeps the newest 10 pairs. |
| `pnpm db:verify` | Verify the newest local backup pair or a JSON path passed as the first argument. |
| `pnpm db:test:prepare` | Ensure the empty `byte_test` database exists in the Neon test project and apply committed migrations without deleting existing data. |
| `pnpm db:restore` | With an existing local backup, replay into a temporary schema in `byte_test`, compare all row counts, and clean up. |

The test connection is derived from `.env.neon.local` and written to ignored
`.env.test.local`. The existing database `neondb` in the test project is
preserved. Never point test commands at the development database.

## Recommended use

Before a development migration or large data repair:

```powershell
$env:BYTE_DB_TARGET = "development"
pnpm db:backup
pnpm db:verify
```

For a data replay check, first apply current migrations to the isolated test
database, then run:

```powershell
pnpm db:test:prepare
$env:BYTE_DB_TARGET = "test"
pnpm db:restore
```

Keep at least one verified copy outside the working computer before relying on
the snapshot for recovery. The `db:restore` test is safe to repeat and removes
its uniquely named temporary schema when it finishes.
