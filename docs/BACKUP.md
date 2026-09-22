# Byte — Backup & Restore (BK1)

A backup that cannot be restored is not a backup. Everything here is
built around the **restore drill** (`npm run db:restore`) — run it, read
the parity table, believe the backup.

## Topology

- Postgres 16 runs in the docker container **`byte-postgres`**
  (port 5432). The Windows host has **no** pg tooling — every
  `pg_dump` / `pg_restore` / `psql` invocation goes through
  `docker exec`, and files cross the boundary via `docker cp`
  (byte-exact; dumps never stream through docker stdout).
- Live database: **`byte`**. Scratch database for drills:
  **`byte_restore`** — created, used, and dropped by the drill script.
- All artifacts land in `backups/` which is **gitignored**.

## Commands

| Script | What it does |
| --- | --- |
| `npm run db:backup` | (1) `pg_dump -Fc` → `backups/byte-YYYYMMDD-HHMM.dump` (written inside the container, `docker cp`-ed out); (2) content JSON snapshot → `backups/content-YYYYMMDD-HHMM.json` (verticals, categories, tags, recipes+variations+items, articles, products, **users count-only** — no password hashes in backups). Keeps the newest 10 of each. |
| `npm run db:verify` | `pg_restore --list` on the newest `.dump` (or an explicit path argument): TOC must parse, version header 13–19.x, ≥1 TABLE + TABLE DATA entry. Proves the archive is intact. |
| `npm run db:restore` | The drill: drop+recreate `byte_restore`, `pg_restore` the newest dump into it, then a **catalog-driven row-count diff of EVERY public table** live-vs-scratch. Prints the parity table; exits non-zero on any mismatch; drops `byte_restore` at the end (`KEEP_RESTORE=1` keeps it for inspection). **Never writes to the live DB.** |
| `npm run db:counts` | Quick row-count probe of the live DB (single source: `prisma/db-counts.ts`). |
| `npm run db:backup-prisma` | Legacy pure-Prisma logical dump (`backup-pg.ts` → JSON + replayable SQL). Kept as an environment-independent fallback. |
| `npm run db:backup-verify` | Legacy replay proof for the `.sql` artifact (scratch schema inside the live DB). |

## Cadence (recommended)

1. **Before every `prisma migrate` / deploy** — `npm run db:backup && npm run db:verify`.
2. **Weekly** — `npm run db:backup` + rotate the newest `.dump` off-machine.
3. **Monthly (or after any incident)** — full drill: `npm run db:restore`.
   Verification without restore is a checksum, not a promise.

## Restore drill (the accepted procedure)

```
npm run db:backup        # fresh artifact (or rely on an existing one)
npm run db:verify        # archive integrity (TOC)
npm run db:restore       # scratch restore + count parity — must print
                         # "RESTORE DRILL PASS — N tables, M rows, zero mismatches"
npm run db:backup        # run twice in a row → two timestamped files,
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
2. `node prisma/seed-taxonomy.mjs` — cooking/health verticals, full
   category tree, base tags (upsert-idempotent).
3. `node prisma/seed-tag-groups.mjs` — the 6 tag groups + grouped tags;
   re-run also repairs group-field drift (upsert-idempotent).
4. `node prisma/seed-registry-p1.mjs` — the 250-ingredient curated
   registry (idempotent upserts; nutrition + provenance preserved on
   overlapping ids). (The JSON-era `db:seed-content` seed was RETIRED in
   Rail 6 — it duplicated these rows and referenced pre-registry tags.)
5. `node prisma/seed-test-accounts.mjs` — test users, partner rows,
   editor content (upsert-idempotent).
6. **Admin bootstrap** — if NO admin row survived:
   `POST /api/admin/setup` with `{ name, email, password, setupToken }`,
   token = `ADMIN_SETUP_TOKEN` from `.env`. One-shot by design (locks
   permanently once any admin exists). Dev credentials are documented in
   the worklog; owner should change the password after first login.
7. **Verify** — re-run the audit (counts match expectations), re-run the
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
