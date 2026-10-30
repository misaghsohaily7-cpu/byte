# BYTE launch operations

This checklist is the release record for the first public launch. A green local build is necessary but does not prove that staging, database migrations, scheduled jobs, backups, or HTTPS are ready.

## Environment and health

- Copy `.env.example` to a local-only env file and replace every placeholder. Production requires distinct `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, and `ANALYTICS_SALT` values. Keep secrets out of source control, command output, and incident reports.
- `ANALYTICS_SALT` must be at least 32 characters and generated independently of passwords, auth secrets, and other deployments. Production analytics skips writes if the salt is missing; the app environment validator also fails startup.
- Query logging is off by default. Set `BYTE_LOG_PRISMA_QUERIES=1` only in a controlled diagnostic environment; query output may reveal submitted values. Seed scripts must use an explicitly supplied runtime `DATABASE_URL` in preference to `.env`, and DB-backed tests/seeds belong on isolated databases only.
- Creator analytics `uniqueVisitors` is the sum of unique session hashes per content entity and UTC day. A visitor who views both a creator page and a recipe can count once for each page that day; it is not a catalogue-wide person count.
- Probe `GET /api/health/live` for process liveness. It returns `200 {"status":"ok"}` without contacting dependencies, so a database outage does not make a running process look dead.
- Probe `GET /api/health` for readiness. `200 {"status":"ok"}` means the process can query Postgres; `503 {"status":"unavailable"}` is a readiness failure. The response deliberately excludes connection details. This probe does not verify payments, media storage, email, or jobs; monitor those separately once their providers are selected.
- Configure the TLS-terminating proxy to overwrite `X-Forwarded-Proto` with the actual scheme and send traffic to the app only from the trusted network. Set `NEXTAUTH_URL` to the canonical HTTPS origin. Verify HTTPS redirect, certificate renewal, HSTS, security headers, and direct-upstream isolation from outside the deployment network.
- Club remains off for launch one. Do not set `gating_enabled=1` until guest and active-member checks pass on recipe family, variation, writer/partner projections, JSON-LD, Cook Mode, and cached site snapshots. Guest response bodies must not contain the original text of locked steps or notes.

## Scheduled jobs

Run exactly one non-overlapping instance of each job and alert on a non-zero exit or a missing successful heartbeat:

| Job | Cadence | Purpose and operating rule |
| --- | --- | --- |
| `pnpm analytics:aggregate` | Daily, after UTC midnight | Rebuilds closed-day entity rollups from the retained raw window and purges raw events older than 90 days. Safe to rerun; alert on transaction failures. |
| `pnpm tiers:calculate` | Daily, after analytics aggregation | Recomputes creator tiers and grace deadlines. Record run start/end, processed/unchanged counts, and failures without logging personal data. |

Use the deployment scheduler rather than an unauthenticated public endpoint. Both scripts currently use PostgreSQL transaction advisory locks and serializable retry handling to prevent overlapping runs; they log structured success/retry events and exit non-zero on failure. The scheduler, cadence, execution identity, heartbeat alert, and failure notification still must be configured and verified on the selected host. Do not run the same job from multiple schedulers.

## Current infrastructure boundary

Byte development and its dedicated integration-test database use separate Neon PostgreSQL projects. The active app, test, migration, seed, backup, and restore paths do not require Docker. `MEDIA_DRIVER=local` stores uploads in `public/uploads`; `MEDIA_DRIVER=s3` deliberately fails because no S3-compatible adapter or provider credentials are configured. No staging environment, deployment workflow, external object store, CDN, monitoring provider, or host-specific scheduler is configured. Keep payment provider in mock/sandbox mode until a staging merchant account and the production acceptance criteria are verified.

Do not point a staging URL at production credentials or production data. Before enabling external deployment, choose a host, domain/TLS termination, staging and production databases, media object store and region, backup destination/retention/encryption key owner, monitoring/alert destination, and scheduler. Keep all credentials in the host's secret manager; do not add them to `.env.example`, image layers, or release artifacts.

## Database change and recovery sequence

1. Restore a recent backup into a dedicated staging database. Inspect migration drift against that database and review the generated diff before running migrations.
2. Run migrations only against the isolated staging target; deploy the same migration set to production only after the staging smoke checks pass.
3. Before a production migration, create and verify a fresh backup using the procedure in [BACKUP.md](./BACKUP.md). Keep a copy outside the database host and confirm retention/alerting with the infrastructure owner.
4. Run a restore drill against staging and compare the expected tables and row counts. Record the backup id, restore result, and operator. Never use production as a fixture database for tests or drills.

For the environment layout, first-deploy checks, and the production-safe Prisma command, follow [DATABASE-DEPLOY.md](./DATABASE-DEPLOY.md). `db:migrate` runs `prisma migrate dev` and is for development only; production uses `db:migrate:deploy` after the backup and staging checks.

## Staging release evidence

Before launch approval, attach the following to the release record:

- build and browser smoke results on the same commit and schema that will be deployed;
- migrations/drift review from the isolated staging database;
- successful health probe, HTTPS redirect/certificate check, and response-header check;
- one successful run and alert-path check for each scheduled job;
- off-host backup confirmation and a passing restore drill;
- cold/warm cache query counts, page JavaScript transfer size, and a bounded concurrent-use test. Report measurements and test setup; do not infer a user-capacity number without load evidence.

Until this evidence exists, launch status is **not yet verified on staging** even when local tests pass.
