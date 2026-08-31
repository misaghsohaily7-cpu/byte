# PROJECT SNAPSHOT — BYTE — PART 3 (DATA, ADMIN, SELF-REVIEW)

---

═══ PART 5 — DATA & COLLECTIONS ═══

## A. Real database collections (Prisma 6 / SQLite at `db/custom.db`)

Current row counts (queried live during this audit): **User 1 · Favorite 0 · SavedFormula 0 · Comment 0**

### `User` (1 row: misaghsohaily7@gmail.com, role=staff, name="misagh")
| Field | Type | Notes |
|---|---|---|
| id | String cuid @id | |
| email | String @unique | login id |
| name | String? | editable via PATCH /api/me (2–40 chars) |
| passwordHash | String? | bcrypt(10); nullable — reserved for future OAuth-only users |
| role | String, default "user" | **only "user" \| "staff" exist** — no admin/editor |
| createdAt / updatedAt | DateTime | "MEMBER SINCE" on /me |

### `Favorite` (0 rows)
| Field | Type | Notes |
|---|---|---|
| id | cuid @id | |
| userId | String → User (Cascade) | |
| contentType | String | "recipe" \| "product" \| "article" |
| contentId | String | **a slug from the JSON seed files** (not a DB FK — content is not in the DB) |
| createdAt | DateTime | |
| — | @@unique([userId, contentType, contentId]) | toggle/upsert basis |

### `SavedFormula` (0 rows)
| Field | Type | Notes |
|---|---|---|
| id | cuid @id | |
| userId | String → User (Cascade) | |
| key | String | composite "recipe/variation" key |
| ts | BigInt | client save epoch ms — newest-wins merge |
| labelsJson | String | serialized `{label_fa, label_en}` |
| mode | String | "pieces" \| "total" \| "flour" |
| pctsJson | String | ⚠️ **inconsistency, see below** |
| anchorJson | String | serialized `{flourG?, totalG?, pieces?, pieceG?}` |
| createdAt | DateTime | |
| — | @@unique([userId, key]) | upsert basis |

### `Comment` (0 rows) — **schema-only orphan: no API route, no UI reads or writes this table**
| Field | Type | Notes |
|---|---|---|
| id / text / authorId(→User, Cascade) | | |
| contentType | String | "variation" \| "article" |
| contentId | String | slug — ⚠️ variation slugs are only unique *within a family*; the unique identifier used elsewhere is the composite `recipe/variation` (formulas). Spec never resolved this. |
| status | String default "published" | hide/unhide moderation designed (C5-4), never built |
| createdAt | DateTime | |
| — | @@index([contentType, contentId, status]) | feed query designed, never written |

## B. Seed "collections" (static JSON in `src/data/`, compiled into the client bundle)

| File | Count | Key fields (as implemented) |
|---|---|---|
| recipes.json | 3 families / 6 variations | see types in Part 4 §7; `steps` = 39 blocks (12 `timer_min`, 3 `is_pro_tip`) |
| articles.json | 3 | `body_fa/en: string[]` (18 paragraphs total), `publish_date` ISO |
| products.json | 4 | display-only; `price_fa/en` are **strings**, `published: boolean` |
| tags.json | 17 | `{id, slug, name_fa, name_en}` — **id === slug for all seeds** |
| ingredients.json | 10 | `type` fixed enum: flour/water/salt/leaven/fat/additive |
| verticals.json | 4 | bakery/pastry/coffee/cold-bar + color token |
| ui.json | 1 object, ~814 lines | all UI copy, `_fa`/`_en` keys |

## C. Inconsistencies between types, seeds, and the (missing) rules — the honest list

1. **`SavedFormula.pctsJson` schema comment vs. reality.** The Prisma comment documents `[{ id, label_fa, label_en, pct, kind }]` (rich rows), but the API's zod validates and stores **plain number arrays** (`pcts: z.array(z.number().finite())`). The comment lies; ingredient identity for a saved formula is lost (only the order matches the source formula). Anyone trusting the schema comment will build the wrong thing.
2. **Visibility asymmetry.** `Product.published` is enforced in getters; **`RecipeFamily` and `Article` have no `published` field at all** — the "published-only visibility" concept from the plan applies to products only. An admin/publish feature will need a migration of the whole content model.
3. **`Comment` table exists; nothing else does.** Schema, indexes, and decisions (B) exist; zero endpoints, zero UI. Dead weight until C5-3/4 or should be dropped until then.
4. **`role` is never checked anywhere.** JWT carries `role`, schema indexes it, register assigns it — but **not a single route or UI branch gates on staff** (the header chip is display-only). Enforcement muscle = 0 today.
5. **Two id regimes designed for Tag** (`id === slug` for seeds vs. cuid "for DB-created rows") — the DB path was never built; if it lands naively, related-content and `/tags/:slug` lookups (which compare against `slug`) diverge from `id`.
6. **`Favorite.contentType` vs `Comment.contentType` vocabularies differ** ("recipe|product|article" vs "variation|article") for the same concept; and variation identity is ambiguous (slug not globally unique — composite `recipe/variation` is used by formulas but unspecified for comments).
7. **Content lives in the bundle, not the DB.** Favorites/formulas reference slugs of JSON content; a content slug rename would orphan user rows silently (the UI tolerates stale slugs by hiding them — data remains, invisible).
8. **Env drift.** Worklog Task 19 records `.env` gaining NEXTAUTH_URL/NEXTAUTH_SECRET/ADMIN_EMAILS/NEXT_PUBLIC_GOOGLE_ENABLED; the actual `.env` today contains **only DATABASE_URL** and dev.log shows the `no_secret` warning. The recorded state and the real state diverged (sandbox reset presumed).
9. **`db:push --accept-data-loss`** is the standard workflow (no migrations directory) — convenient in dev, dangerous near real data.

---

═══ PART 6 — ADMIN PANEL INVENTORY ═══

**There is no admin panel. Zero /admin routes, zero admin screens, zero admin APIs, zero role-guarded anything.**

| Planned (from the gated CHANGE plans) | Status today | What it can actually do |
|---|---|---|
| /admin gate (email login) | **missing** | — |
| Tags CRUD table | **missing** | — |
| Recipe editor | **missing** | — |
| Variation editor + Step List editor | **missing** | — |
| Article editor | **missing** | — |
| Product editor | **missing** | — |
| RelatedContentPicker (recipes/articles/products tabs) | **missing** | — |
| Comments moderation (/admin/comments) | **missing** | — |
| Media library | **missing** | — |
| Analytics/insights | **missing** | — |
| SEO panel | **missing** | — |
| JSON import (content) | **missing** | — |

What exists at the edges (honest inventory of the closest things):
- **`role: "staff"`** — assigned at registration (first user or ADMIN_EMAILS) and displayed as a chip in the header dropdown. Powers nothing.
- **`/me`** — self-service (profile rename, favorites/formulas shelves). This is *user* surface, not admin.
- **Repository helpers built for a future admin** — `getTagUsage()` (delete-warning counts), `searchTags()` (editor multi-select), `related_*_ids` triples, `Product.published`, `StepBlock.image?` (reserved for media) — ready-to-wire primitives, zero UI.
- **Dev harness `/foundation`** — internal build-log/demo screen, left in the public build (not admin-gated).

If the reviewer's checklist requires an admin panel, the correct score for this project today is **0/N present**.

---

═══ PART 7 — HONEST SELF-REVIEW ═══

### 1. The 5 weakest / riskiest parts

1. **The missing NextAuth secret (env drift).** `.env` has only `DATABASE_URL`; dev.log fires the `no_secret` warning. In dev NextAuth masks this with a fallback; in any real deployment sessions break or, worse, behave inconsistently across server instances. It also means the *documented* env state and the *actual* env state have already diverged once — process risk, not just config risk. **Severity: highest, and the cheapest fix.**
2. **HashRouter SPA for a content publication.** Every "page" lives at `byte.food/#/…`. Per-page SEO is client-injected (document.title/meta hooks + JSON-LD), there is **no sitemap**, and crawlers that don't execute JS see one empty shell. For a magazine whose product *is* content, this is an architectural ceiling. Fixing it later = migrating all 17 routes to App Router.
3. **Content is compiled into the JS bundle.** All recipes/articles/products/tags/ui strings are build-time JSON imports. No CMS, no admin, no publish pipeline; a typo fix requires a redeploy; and bundle size grows linearly with content. The repository boundary (`data/index.ts`) was designed for a future DB swap — good — but nothing behind that boundary is dynamic today.
4. **First-user-becomes-staff + `db:push --accept-data-loss`.** The staff bootstrap consumed its one shot (the single user is staff). But the standard reset workflow silently wipes the DB — and then **the next random person to register becomes staff**. There's also no rate limiting on /api/auth/register or login, no email verification, and **no password reset at all** (a forgotten password = permanent lockout).
5. **Zero tests + orphaned schema.** Not one test file for the app (the `tests/` folder is sandbox shell scripts). All QA has been manual agent-browser sweeps — excellent discipline, but unrepeatable at scale. Meanwhile the `Comment` model ships with no endpoints/UI (schema lies about the product), and `SavedFormula.pctsJson`'s doc comment contradicts what's actually stored.

### 2. Hardcoded content, formulas, or step counts that should be data

- **The DOUGH.CALC tool hub cards** (`RATIO.LAB`, `LAMINATION.CALC`, `DILUTION.SYS` + their world colors + "SOON" chips) are hardcoded JSX in `tools-screen.tsx` — should be data rows.
- **Ingredient `type` is a closed TS enum** ("flour" | "water" | "salt" | "leaven" | "fat" | "additive") — a dairy/liquid-fat/levain item needs a code change, not a JSON edit. Same for `Difficulty` and the vertical→color token map (`vertical-colors.ts` maps 5 fixed tokens; a 5th world with a new color needs code).
- **Formula cap 24** is duplicated in two places (client store in `use-my-formulas.ts` and `CAP = 24` in the API) — change one, split-brain the other.
- **Reading speed (200 wpm)** and **name-length limits (2–40)**, **password policy (8–72)**, **bcrypt rounds (10)** — constants scattered in code; fine, but they're policy decisions living in source.
- **Category values** ("pizza", "flatbread", "focaccia"…) are free strings in JSON with no registry — the /recipes category chips derive from usage, but nothing validates consistency across families.
- The good news: recipe/article/product/tag content itself, all UI strings, and the worlds are genuinely data (JSON) — the "content is data" discipline is real where it exists. What's hardcoded is the *product behavior* surface.

### 3. Security gaps in rules or guards

- **NEXTAUTH_SECRET absent** (see #1) — sessions rest on the dev fallback.
- **`role` never enforced** — no middleware, no `requireStaff()` helper; nothing prevents a future page from forgetting the check because there's no pattern to forget.
- **Open registration, no rate limit, no email verification, no password reset.** Bcrypt(10) protects stored hashes, but `/api/auth/register` will happily create unlimited accounts.
- **Staff-bootstrap regression path**: DB reset → first new registrant is staff (see #1's combo).
- **No CSP/security headers** beyond Next defaults; `dangerouslySetInnerHTML` used for JSON-LD (content is static/seed-derived — low risk today, but the pattern is live).
- **All content ships client-side** — anything editorially "private" would be public-by-bundle. Fine now; a trap later (e.g. if premium/PRO content is "hidden" in the same JSON).
- The actual guards that exist (getServerSession + per-user scoping + zod on every custom route) are **correct and consistent** — the gap is everything they don't cover yet, not what they do.

### 4. Duplicated logic that will break when features grow

- **CAP 24** (above) — client and server copies.
- **The bilingual `_fa/_en` convention is convention-only.** No zod/schema enforces pairs in JSON; `pickField()`'s fa→en fallback silently masks a missing translation. A content editor (E4) writing half-translated objects will produce quiet FA-default content with no warning.
- **Two favorites/formulas sources of truth** (localStorage + DB) reconciled by union-merge. Deletes are the hard case: the union semantics mean a delete on one device resurrects if the other device re-merges before syncing. Documented, deliberate, but a known divergence class.
- **Guard boilerplate** repeated per route handler (`getServerSession` + 401 + try/catch + `{error: "code"}`) — five copies; a shared `withAuth()` helper is overdue before route #6.
- **Tag identity duality** (id=slug seeds vs planned cuid DB rows) — two regimes designed, one implemented; landing the other naively breaks `/tags/:slug` and related-id lookups.
- **`getServerSession(authOptions)` string** appears in every route — if authOptions moves, five files churn.

### 5. What to fix FIRST before adding pastry/other verticals

In order:
1. **Restore/complete `.env`** (NEXTAUTH_SECRET, NEXTAUTH_URL, ADMIN_EMAILS) and change staff bootstrap to allow-list-only. One hour, removes the top risk.
2. **Decide the content backend** — move recipes/articles (at minimum) into Prisma behind the existing `data/index.ts` boundary, or adopt a CMS. Every new vertical multiplies JSON, bundle size, and deploy coupling. *After* this, "bread builder E4 + auto-publish" becomes implementable against real data instead of a third content store.
3. **Escape HashRouter** → App Router routes (unlocks real SEO, sitemap, per-route code-splitting). Big migration; the screens are already isolated components, so it's mechanical but must be scheduled.
4. **Add the auth middleware pattern** (`withAuth`/`withStaff` route wrappers) and either ship comments (C5-3/4) or delete the orphan `Comment` model until it's real.
5. **JSON schema validation at import time** (zod over recipes/articles/products/tags enforcing `_fa/_en` pairs and slug/id integrity) — turns the silent-content-corruption class of bugs into build failures.

### 6. Performance concerns

- **Single client bundle, no route-level code-splitting.** `byte-app.tsx` imports all 18 screens eagerly inside one `dynamic(ssr:false)` boundary — every visitor downloads every screen (including the 743-line dough calculator) on first paint. React.lazy per route would cut this meaningfully with a one-line change per screen.
- **Content-in-bundle scaling**: bundle grows O(recipes+articles+products+tags+ui). Trivial at today's 3+3+4; wrong at 300. (Same root cause as §5 item 2.)
- **Dead dependency weight**: mdxeditor, recharts, react-syntax-highlighter, react-hook-form, dnd-kit, react-query, zustand, uuid, date-fns, next-intl, sonner… installed, mostly unimported (tree-shaking spares the bundle, but they slow installs, audits, and upgrades — and invite accidental use in conflicting patterns, e.g. react-query vs the existing useSyncExternalStore stores).
- **Prisma `log: ['query']`** unconditionally on — chatty logs in production; should be dev-only.
- **Runtime perf is in good shape** for the current scale: `useSyncExternalStore` stores are granular (no context-wallow re-renders), scroll listeners are rAF-throttled passive, `getRandomVariation()` is handler-only (SSR-safe), fonts are self-hosted with `display: swap`, images are tiny SVGs. The risks are structural (bundle/architecture), not micro.
- **SEO-as-performance**: hash routing means none of Next's streaming/SSR/ISR strengths are actually used — the app pays the Next.js bundle tax without collecting the server-render benefits.

---

### Reviewer's one-paragraph verdict (as the code sees itself)

BYTE today is a **well-crafted, honestly-labeled demo-stage publication**: verified bilingual content product, real accounts, disciplined repository boundary, exemplary manual QA trail — sitting on top of **demo-stage infrastructure**: seed JSON in the bundle, hash routing, no admin, no publish pipeline, orphaned comment schema, and a one-line env file that no longer matches its own build log. The gap between the *product* (polished) and the *platform* (scaffolding) is the single most important thing a senior review should walk away knowing.
