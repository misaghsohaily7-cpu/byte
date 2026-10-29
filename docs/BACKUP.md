# Byte — Backup & Restore (BK1)

A backup that cannot be restored is not a backup. Everything here is
built around a restore drill (`bun run db:restore`) — run it, read
the parity table, believe the backup.

## Current production-readiness status

The scripts below currently create local Docker backups under the gitignored
`backups/` directory. They do not upload to another host, encrypt artifacts,
back up `public/uploads`, schedule themselves, or send failure alerts. Treat
them as local recovery tooling, not as a production backup policy. The
production destination, retention, encryption key owner, schedule, and alert
channel must be chosen and verified before launch. Do not point a restore drill
at a database until its environment has been confirmed as isolated staging.

## Topology

- Postgres 16 runs through Docker Compose in the container **`byte-postgres`**
  (bound to `127.0.0.1:5432`). The Windows host has **no** pg tooling — every
  `pg_dump` / `pg_restore` / `psql` invocation goes through
  `docker exec`, and files cross the boundary via `docker cp`
  (byte-exact; dumps never stream through docker stdout).
- Live database: **`byte`**. Scratch database for drills:
  **`byte_restore`** — created, used, and dropped by the drill script.
- All artifacts land in `backups/` which is **gitignored**.

The Docker-native backup and restore scripts assume the named container is a
non-production Docker Postgres instance. A restore drill creates and drops
`byte_restore` in the same Postgres instance as its source database. Never run
`db:restore` against the production host, even though it leaves the source
database read-only. For a production backup, use the database provider's
backup/export process or `pg_dump`, store a copy off-host, then restore and
verify it in an isolated non-production instance. For an isolated local
restore drill, follow `docs/DATABASE-DEPLOY.md` rather than creating the
scratch database in the primary local instance.

## Commands

| Script | What it does |
| --- | --- |
| `bun run db:backup` | (1) `pg_dump -Fc` → `backups/byte-YYYYMMDD-HHMM.dump` (written inside the container, `docker cp`-ed out); (2) content JSON snapshot → `backups/content-YYYYMMDD-HHMM.json` (verticals, categories, tags, recipes+variations+items, articles, products, **users count-only** — no password hashes in backups). Keeps the newest 10 of each. |
| `bun run db:verify` | `pg_restore --list` on the newest `.dump` (or an explicit path argument): TOC must parse, version header 13–19.x, ≥1 TABLE + TABLE DATA entry. Proves the archive is intact. |
| `bun run db:restore` | The drill: drop+recreate `byte_restore`, `pg_restore` the newest dump into it, then a **catalog-driven row-count diff of EVERY public table** live-vs-scratch. Prints the parity table; exits non-zero on any mismatch; drops `byte_restore` at the end (`KEEP_RESTORE=1` keeps it for inspection). Use only against a confirmed non-production instance. |
| `bun run db:counts` | Quick row-count probe of the live DB (single source: `prisma/db-counts.ts`). |
| `bun run db:backup-prisma` | Legacy pure-Prisma logical dump (`backup-pg.ts` → JSON + replayable SQL). Kept as an environment-independent fallback. |
| `bun run db:backup-verify` | Legacy replay proof for the `.sql` artifact (scratch schema inside the live DB). |

`db:verify` checks the PostgreSQL archive table of contents. It does not prove
that a clean isolated database can be restored; `db:restore` is the end-to-end
row-count drill, and it creates/drops a scratch database on the selected
PostgreSQL instance. Media files are not included in either database backup.

## Cadence (recommended)

1. **Before every `prisma migrate` / deploy** — `bun run db:backup && bun run db:verify`.
2. **Weekly** — `bun run db:backup` + rotate the newest `.dump` off-machine.
3. **Monthly (or after any incident)** — full drill: `bun run db:restore` on
   an isolated non-production Docker Postgres instance only.
   Verification without restore is a checksum, not a promise.

## Restore drill (the accepted procedure)

```
bun run db:backup        # fresh artifact (or rely on an existing one)
bun run db:verify        # archive integrity (TOC)
bun run db:restore       # scratch restore + count parity — must print
                         # "RESTORE DRILL PASS — N tables, M rows, zero mismatches"
bun run db:backup        # run twice in a row → two timestamped files,
                         # never overwrite an earlier backup
```

Drill pass criteria: exit 0 **and** every row of the parity table `OK`
**and** `byte_restore` gone afterwards (`psql -l` shows no such DB).

## Disaster playbook (seed-path recovery — proven in RC1)

When the DB is damaged/partially wiped and the newest dump is older than
the authored source data, recover by replaying the (idempotent) seeds,
then repair content the seeds know nothing about:

1. **Audit first, read-only** — counts + identity rows (verticals,
   categories, tags, recipes, articles, products, users, partners).
   Classify what is missing vs corrupted before touching anything.
2. `node prisma/seed-taxonomy.mjs` — all six canonical verticals, full
   category tree, base tags (upsert-idempotent).
3. `node prisma/seed-tag-groups.mjs` — the 6 tag groups + grouped tags;
   re-run also repairs group-field drift (upsert-idempotent).
4. `node prisma/seed-registry-p1.mjs prisma/data/registry-p1.json` through
   `registry-p5.json` — run the same seeder once for each curated part
   (320 ingredients total; idempotent upserts; nutrition + provenance
   preserved on overlapping ids). Then apply
   `prisma/data/ingredient-registry-repairs.json` through the admin Import
   flow with `update_existing` enabled, after reviewing its dry-run. (The
   JSON-era `db:seed-content` seed was RETIRED in Rail 6 — it duplicated
   these rows and referenced pre-registry tags.)
5. `node prisma/seed-ontology.mjs` — curated density, allergen, vertical,
   and builder-group associations for the current registry ids.
6. `node prisma/seed-test-accounts.mjs` — test users, partner rows,
   editor content (upsert-idempotent).
7. **Admin bootstrap** — if NO admin row survived:
   `POST /api/admin/setup` with `{ name, email, password, setupToken }`,
   token = `ADMIN_SETUP_TOKEN` from `.env`. One-shot by design (locks
   permanently once any admin exists). Dev credentials are documented in
   the worklog; owner should change the password after first login.
8. **Verify** — re-run the audit (counts match expectations), re-run the
   seeds a second time (counts must be IDENTICAL — idempotency proof),
   and live-probe `/`, `/recipes`, a recipe page, `/shop`, anon `/admin`
   → 307.

When the lost data is NOT in the seed sources (live editorial changes,
user accounts): restore the dump instead —
`pg_restore -d byte --clean --if-exists <dump>` against a stopped app
(this is the one path that writes the live DB; take a fresh backup
*immediately before* it).

## Files

- Scripts: `prisma/db-lib.ts`, `prisma/db-backup.ts`, `prisma/db-verify.ts`,
  `prisma/db-restore.ts` (+ legacy `backup-pg.ts` / `verify-backup-pg.ts`).
- Artifacts: `backups/*.dump`, `backups/*.json` (gitignored, rotation 10).
