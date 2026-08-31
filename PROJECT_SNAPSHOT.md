# PROJECT_SNAPSHOT.md — INDEX

The full audit exceeded a single file, so it was split exactly as instructed (in order, paste all three):

| File | Contents |
|---|---|
| **PROJECT_SNAPSHOT_1.md** | **PART 1** — Project meta (real stack vs. template assumptions, versions, scripts, ENV STATUS ⚠️, compile pass/fail, git log) · **PART 2** — Feature status matrix (26 features, brutally honest) · **PART 3** — File tree |
| **PROJECT_SNAPSHOT_2.md** | **PART 4** — Key files, full verbatim content (package.json, router, auth, db init, repository layer, data model, Prisma schema, one full seed recipe, formula math, the truth about the "publish flow") |
| **PROJECT_SNAPSHOT_3.md** | **PART 5** — Data & collections + inconsistencies · **PART 6** — Admin panel inventory (it is empty — stated plainly) · **PART 7** — Honest self-review (5 weakest parts, hardcoded things, security gaps, duplication, fix-first order, performance) |

Three findings the reviewer should read first (all in _1 and _3):
1. **ENV drift**: `.env` contains only `DATABASE_URL`; the NextAuth variables recorded as added are gone and the `no_secret` warning is live in dev.log.
2. **No admin panel, no E4 bread builder, no publish pipeline, no sitemap** — several exist only as gated plans in `worklog.md` (Tasks 1–20).
3. **Architecture ceiling**: HashRouter + content-compiled-into-bundle — polished product, demo-stage platform.
