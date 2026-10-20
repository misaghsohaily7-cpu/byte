# BYTE database deployment

## Local PostgreSQL with Docker Compose

The local PostgreSQL service is defined in [`compose.yaml`](../compose.yaml).
It uses PostgreSQL 16, the persistent named volume `byte-pgdata`, a health
check, and a host binding limited to `127.0.0.1:5432`.

Copy [`.env.docker.example`](../.env.docker.example) to `.env.docker` and set
the local PostgreSQL user, password, and database. Use those same credentials
in `.env`'s `DATABASE_URL` and `DIRECT_URL`; both URLs address the same local
database. Keep `.env` and `.env.docker` private and out of Git. On a fresh
machine, create the persistent volume once with `docker volume create
byte-pgdata`. Validate the Compose settings with `docker compose config
--quiet`, start the database with `docker compose up -d db`, and check its
health with `docker compose ps`.
`docker compose down` stops the service but keeps the named data volume. Never
use `docker compose down --volumes` when you want to keep local data.

The application still runs separately on the host (`bun run dev`). Compose
manages only the database; it does not containerize the Next.js application.

## Keep one application database in each environment

Local development and production must use separate PostgreSQL instances. Keep
the existing local Docker database named `byte`; create or retain one
production database named `byte` on the server. The names can match because
the instances and credentials are separate. Never point local `.env` at the
production database.

`DATABASE_URL` and `DIRECT_URL` are connection paths to the same logical
database, not separate databases. Use a pooled `DATABASE_URL` only when the
runtime has a pooler; set `DIRECT_URL` to the direct PostgreSQL endpoint for
migrations. Without a pooler, both can use the same URL. Keep production values
in the server's secret/environment settings. `.env` and `.env.local` are local
files and must not be committed or copied to the server.

## Inspect the server before the first deployment

Run these read-only checks in a shell on the server. They show Docker
containers and non-template database names without printing connection
passwords:

```sh
docker ps --all --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}'
docker exec <container-name> sh -c 'psql -U "$POSTGRES_USER" -d postgres -Atc "SELECT datname FROM pg_database WHERE datistemplate = false ORDER BY 1;"'
docker exec <container-name> sh -c 'psql -U "$POSTGRES_USER" -d byte -c "\\dt"'
```

If the server already has a `byte` database, preserve it until its contents and
migration history are understood. Take and verify a backup before changing its
schema. If tables exist but Prisma migration history is missing or does not
match the repository, stop and resolve the baseline/drift before deployment;
do not reset or recreate the database to make the command pass.

## Apply migrations safely

Commit the migration directories under `prisma/migrations` with the code. On
the server, configure the production environment variables, install the
committed dependencies, verify the migration state, and apply committed
migrations with:

```sh
bunx prisma migrate status
bun run db:migrate:deploy
```

The project script `db:migrate:deploy` runs `prisma migrate deploy`. The
existing `db:migrate` script runs `prisma migrate dev`; use it only for local
development. Do not run `db:reset` or `db:push` against production. Before a
production migration, verify a fresh off-host backup and the same migration
set on staging. If no isolated staging environment is available, do not treat
the production migration as launch-verified.

## Backups and restore drills

The repository's `db:backup` and `db:restore` helpers use Docker container
`byte-postgres`. The restore drill creates the temporary `byte_restore`
database in that same Postgres instance, compares row counts, then removes it.
Use these Docker-native helpers only with a confirmed non-production
instance. Do not run the restore drill on the production host. For production,
use provider-managed backups or `pg_dump`, keep a copy outside the host, and
restore it into an isolated temporary or staging Postgres instance for
verification. The temporary restore database must be removed after the drill.

For a local restore proof that must leave the Compose database untouched,
start a temporary PostgreSQL 16 container with no published port and no
external network, copy the dump into it, run `pg_restore --list`, restore into
its temporary database, and compare public-table row counts. Remove that
temporary container after the check. Do not use the `db:restore` helper for
this isolated procedure: that helper creates `byte_restore` inside the
selected `byte-postgres` instance.
