# BYTE — ARCHITECTURE

The working map of the codebase: what exists, where truth lives, and which
conventions are load-bearing. Written at MEGA-PHASE P4; sections marked with
phase tags reference the delivery history in the worklog. The CLEANUP RAILS
(Rail 1–11) ran afterwards and are summarized in §8b; the naming glossary
(§13) resolves the nutrition/servings vocabulary.

Stack: **Next.js 16 (App Router, Turbopack) · Prisma 6 + Neon PostgreSQL · Tailwind
v4 · zod 4 · next-auth v4 (credentials + optional Google OAuth + Iran SMS OTP)
+ Mobile Bearer JWT · vitest**. Optional zero-dependency Redis HTTP REST
adapter (`src/lib/redis.ts`, Upstash-compatible with automatic local fallback)
backs catalog caching and distributed rate limits; pluggable media storage
(`src/lib/storage/index.ts`, `src/lib/storage/s3.ts`) supports local disk or
SigV4 S3-compatible buckets (ArvanCloud S3, Cloudflare R2, AWS S3, MinIO). No
background job queue or Sentry DSN yet.

---

## 1. Domain model

```
User ──┬── 1:1 ── Partner (B2B brand; status: pending|approved|suspended,
       │          isTrusted, commissionRate, verticals M2M Vertical)
       ├── 1:N ── Recipe   (authorId — editorial attribution, C1 profiles)
       ├── 1:N ── Article  (authorId)
       ├── 1:N ── Product  (partnerId — 3A partner submissions)
       ├── 1:N ── Subscription ── N:1 MembershipPlan (BYTE CLUB, R5b)
       ├── 1:N ── Favorite (@@unique userId+contentType+contentId;
       │          contentId stores SLUGS, mirrors the localStorage shelf)
       ├── 1:N ── Comment  (contentType variation|article + DB-id target,
       │          status published|hidden)
       └── 1:N ── UserSetting (@@unique userId+key)

Vertical ──< Recipe ──< RecipeVariation ── Formula (embedded JSON, §6)
                                        └─< FormulaItem >─ Ingredient
Vertical ──< Article, Product (+ ProductVariant placeholder, unused)
Tag (grouped: tagGroup + kind) ── M2M ── Recipe | Article | Product
```

Key facts:

- **Family → Variation** is the content spine: a `Recipe` owns
  `RecipeVariation`s (flours/ferment variants); the calculator tools, the
  recipe screens and the admin editors all speak this pair (§5, §7).
- **No numeric price.** `priceFa/priceEn` (and `*_fa/*_en` everywhere money
  appears) are EDITORIAL strings ("۸۵۰٬۰۰۰ تومان"); the cart parses digits
  from them with BigInt math (`src/lib/cart-math.ts`) — display truth only,
  never arithmetic on strings elsewhere.
- Ingredients are a registry of rows (`Ingredient`: id, bilingual name,
  type, nutrition per-100g) referenced by `FormulaItem`.
- Passwords: bcryptjs hash on `User.passwordHash`; `User.isActive` soft
  disable; `User.sessionVersion` powers session invalidation (§2).

## 2. Auth & sessions

- **Web sessions**: next-auth v4, **JWT strategy** (30-day), supporting
  **Credentials** (email/password), optional **Google OAuth** (gated by
  `NEXT_PUBLIC_GOOGLE_ENABLED`), and **Iran SMS OTP** (`/api/auth/sms/`,
  backed by `src/lib/sms/otp.ts` & `src/lib/sms/phone.ts`). Credentials login
  normalizes `email.trim().toLowerCase()`; `authorize()` refuses accounts
  without a hash or with `isActive === false`.
- **Mobile API auth** (`src/lib/mobile-auth.ts`, `/api/v1/auth/`): short-lived
  HS256 **Mobile Bearer JWT** (`15m` TTL, `purpose: "mobile-access"`, carrying
  `sver` checked against `User.sessionVersion`) paired with a 30-day
  SHA-256-hashed rotating **`MobileRefreshToken`**.
- **Guards** (`src/lib/me-guard.ts`, `src/lib/admin-guard.ts`):
  - `requireLiveMe()` — every `/api/me*` route: session (web cookie or Mobile
    Bearer JWT) → LIVE DB user → must exist and be active. The JWT is only a
    pointer; the DB is the gate.
  - `requirePanel()` / `requireAdmin()` — `/api/admin*`: live role from DB
    (`admin|editor|staff` ∈ PANEL_ROLES; `staff` ≡ editor) plus
    `sessionVersionMatches(session.sver, live)`.
  - Pages: the `(panel)` layout admits panel roles; ADMIN-only pages
    (users, partners, members, profile edit) run their own `isAdminRole`
    check and render the shared `<AdminForbidden>` retro 403 card — the API
    layer is the real boundary, the page card is UX. Editors and creators
    receive trimmed role decks (`EDITOR_NAV` / `CREATOR_NAV` in
    `admin-chrome.tsx`) alongside dedicated `/editor` and `/creator` panels.
- **sessionVersion** bump (password change, role change, admin deactivate)
  silently invalidates every stale web and mobile token: guards compare and
  bounce to login (`?expired=1`). Client refreshes its own copy via `update()`.
- **Rate limits** (`src/lib/rate-limit.ts`): uses the shared Redis HTTP REST
  fixed-window counter (`redisFixedWindowHit` in `src/lib/redis.ts`) when
  Redis is configured, degrading cleanly to a process-local in-memory sliding
  window otherwise (register 5/10min·IP · forgot 3/h·email · reset 15min·IP
  10 · change-pw 5/15min · comment 5/h · partner-apply 5/15min · uploads
  20–40/10min · payments 10/h · SMS OTP).
- **Password reset**: single-use token stored hashed, expiry window, email
  is dev-console/logged until SMTP lands; `/reset-password` exchanges it and
  bumps sessionVersion.

## 3. Content pipeline & visibility

Public content is gated by ONE rule (`src/data/index.ts`):

```
visible = published === true
       && approvalStatus === "approved"
       && (partnerId === null || partner.status === "approved")
```

So a suspended partner's approved products vanish publicly without touching
the rows (P2 test: `test-p3-hidden-yeast`). Partner submissions enter as
`approvalStatus: "pending"` → Approvals desk (panel role) flips them.

- **Read path & ISR preservation**: the `(site)` layout
  (`src/app/(site)/layout.tsx`) builds a slim public-only shell snapshot via
  `buildPublicSiteShellSnapshot()` (`src/lib/site-content.ts`, zero session or
  header reads) → `ContentProvider` (client) serves the same sync getters
  (`@/data` server ↔ `@/data/client`). Because the shell never touches cookies
  or headers, public `(site)` routes stay on ISR (`revalidate = 60`) with zero
  risk of leaking Club/Pro fields. Detail routes (`/recipes/[slug]`,
  `/log/[slug]`, Cook Mode) resolve the viewer per-request (`resolveViewer()`)
  and fetch access-tiered bundles (`getSiteRecipeBundle`, `getSiteArticle`)
  keyed by `(slug, accessLevel)`.
- **Write path**: every publish/approval change calls
  `revalidateContent()` (`src/lib/revalidate-content.ts`) — expires
  `PUBLIC_CONTENT_SNAPSHOT_TAG`, bumps the in-memory + Redis catalog cache
  version (`bumpRedisCatalogVersion`), and runs a deterministic FULL
  `revalidatePath(path, "page")` sweep (home, listings, dynamic detail routes,
  playlists, shop, writers/partners/tag pages, sitemap).
- **Caching & Redis**: public routes export `revalidate = 60` (ISR);
  account surfaces are `force-dynamic`. `src/lib/site-content.ts` layers
  `unstable_cache` + in-process memory cache + optional Redis HTTP REST cache
  (`withCatalogRedisCache` in `src/lib/redis.ts`, Upstash-compatible with
  automatic no-op fallback when unset). `/api/admin/revalidate` re-exposes
  the sweep for staff sessions + `REVALIDATE_SECRET` script calls.

## 4. Bilingual rules

- Every localizable field is an `xxx_fa` / `xxx_en` PAIR (columns, JSON
  blobs, ui.json keys). Persian is the product default; `lang` lives in a
  client context + cookie.
- `pickField(obj, field, lang)` (→ `t(ui, "key")` in components) falls back
  `lang → fa → en → ""`. Callers pass the BARE field name ("comments_pub"),
  never a suffixed one.
- All UI copy lives in `src/data/ui.json` under per-screen blocks
  (cart, me, auth, tools…). New blocks follow the same `key_fa/key_en`
  convention; typed access is `UI.block as Record<string, string>`.
- Render direction switches with language (`dir="rtl"` on text surfaces);
  mono chrome strings (INPUT.SYS, PICK.A.FAMILY, 403) stay LTR always.
  Digits: English view = Latin, Persian view = ۰-۹ (cart-math handles both
  directions of parsing).

## 5. Measurement system

- **Units** (`src/lib/units.ts`): one registry `UNITS` (mass/volume/count/
  ratio kinds) + `toGramsPer(unit)` conversion table; `UNIT_ENUM` feeds zod;
  unknown units return `null` (never guessed).
- **measureMode** on a variation: `bakers` (percentages — the tool/scaler
  domain), `standard` (ABSOLUTE amounts: `bakersPct` carries the gram
  amount; unit column tells the kind), `ratio` (pasta-style, flour = 1).
  The DB column is shared; the mode decides interpretation — normalize at
  the edge, never mutate stored rows.
- **Dough-source single truth**: `src/lib/tools/dough-source.ts` is THE
  resolver — every pizza family either maps to a live recipe
  (`DOUGH_FAMILY_MAP`) whose gated baker's-mode variations REPLACE its
  preset variants (DB wins entirely, flour normalized to Σ100) or falls
  back to static presets. `isScalableBakersVariation()` is the one gate the
  pizza tool, the bread scaler and the calculator payload all share —
  tool disagreement is structurally impossible.
- Nutrition: per-100g `Ingredient` rows × formula grams (`use-nutrition`
  hook); rows whose unit has no `toGrams` entry are SKIPPED and reported
  as missing (§10 — P5 rule), never treated as grams.

## 6. JSON blob policy

Every Prisma `Json` column has a zod schema in
`src/lib/schemas/content-json.ts` — **the same module is imported by the
server repositories AND by the admin editors**, so both sides validate the
same contract (`steps`, `story`, `body`, `formula` + items, `features*`,
`meta`, `tagSlugs`, `related*Ids`, `imagesJson`, review meta…).

Rules:

1. **Validate on write, normalize on read.** Rows are stored as authored;
   mappers (`@/data` `mapRow`, admin repos) run `safeParse` + fill defaults
   AT QUERY TIME. A malformed legacy row degrades to a safe empty shape —
   it never crashes a page and never silently rewrites the DB.
2. No blob is "free-form" — an untyped blob is how drift becomes folklore.
   New blob columns require a registry entry + test (`content-json.test.ts`
   pins the contract).
3. Embedded-value convention: no second-class tables for small value
   objects (Formula items, Fermentation, SEO meta) — they live in the
   parent's JSON and are addressed by path, keeping writes single-statement
   and atomic.

## 7. Admin UI contract

> **Design language lives in [`docs/DESIGN.md`](docs/DESIGN.md)** — the
> single source of truth for tokens (color/type/spacing/motion), the press
> model (`KEYS PRESS · LINKS UNDERLINE · LINKED CARDS LIFT ONLY`,
> `.pressable` / `.pressable-sm`), CRUMB's six colors, wordmark locks and
> RetroButton tones. §7 below describes the admin surfaces ONLY; anything
> visual it references is defined there, never re-specified here.

- **Bilingual panels**: Admin, Creator, Editor, and Partner panels all carry
  a live **FA (RTL) / EN (LTR) toggle** (`PanelLangToggle` + `useAdminLang`)
  rather than fixed LTR-only chrome.
- **Shell & sections**: `admin-chrome.tsx` — retro window-chrome nav (24 admin
  sections across WORKSPACE / MODERATION / TOOLS & DATA / OWNERS, including
  `/admin/analytics`, `/admin/orders`, `/admin/messages`, `/admin/ads`
  [+ sponsors], `/admin/assistant`, `/admin/tools`, and `/admin/security` MFA),
  role-filtered decks (`CREATOR_NAV`, `EDITOR_NAV`, `PANEL_PREVIEW_NAV`),
  pending-count & draft badges, and cream/ink/mustard retro tokens
  (`border-2 border-ink`, `shadow-hard`).
- **Standalone role panels**: dedicated `/creator` (`/creator/panel`),
  `/editor` (`/editor/panel`), and `/partner` (`/partner/panel`,
  `/partner/(dash)`) workspaces operate alongside `/admin` with role-scoped
  navigation and guards.
- **Canonical URLs**: `/admin/recipes/<slug>/edit`,
  `/admin/articles/<slug>/edit`, `/admin/products/<slug>/edit` — list
  → EDIT, never modals for content; the editor tabs (Basics / Variations /
  Formula / SEO / Media…) own one field family each and write through
  dedicated `/api/admin/*` routes with the §6 zod registry.
- **Guard contract**: pages may 403-card for UX, but every admin mutation
  re-checks `requirePanel`/`requireAdmin` LIVE. Editor-writable surfaces:
  content, registry, approvals; user/partner/member/settings are admin-only
  down to the API.
- **Publishing side effects**: any status flip calls `revalidateContent()`
  server-side; the client never re-fetches the whole snapshot.

### 7a. Component structure after Rail 10/11 (no export renames)

The three largest client files were split into focused section components;
the shells keep the same public exports (re-exports) so pages and tests
import from the OLD paths still.

```
admin/(panel)/ingredients/
  ingredients-client.tsx   (598)  shell — state, fetches, filters, URL chips
  ingredient-shared.ts     (170)  types, TYPES, patchPayloadFromDraft, needsMapping
  ingredient-table.tsx     (125)  registry table (R2a) incl. bulk-selection
  promotion-queue.tsx      (102)  sandbox queue (UI2)
  ingredient-dialog.tsx    (331)  create + shared edit/promote dialogs
  bulk-bar.tsx             (153)  bulk edit bar (UI4)

admin/(panel)/recipes/[id]/edit/
  edit-client.tsx         (1226)  shell — state, dirty tracking, PUT save,
                                    BASICS/TIMES/META/MEDIA/STORY/CARE/
                                    STATE/AUTHOR/TAGS/SEO/actions
  edit-shared.tsx          (254)  row shapes + JSON parsers + Field shells
  repeater-sections.tsx    (503)  the 8 JSON repeaters (NUTRITION…SWAP)
  brew-serve-panels.tsx    (118)  BREW.PARAMS + SERVE.PARAMS (bar)
  variation-section.tsx    (181)  variations list + create/delete

admin/(panel)/recipes/[id]/editor/
  bread-builder.tsx         (855)  legacy bakery shell — state, row ops,
                                    create-on-type, MEASURE.SYS, save
  bread-builder-shared.ts    (61)  BuilderVariation/PickerIngredient/
                                    RegistryBundle/FormulaRow + GROUPS
  formula-table.tsx         (414)  GroupBlock (baker's-% surface) +
                                    FlatFormulaRows (standard/ratio)
  hydration-calc.tsx        (148)  LiveSummaryPanel + ReceiptPreview +
                                    AddDialog (renders BreadTotals)
```

Stability rules proven in the splits: GroupBlock/FlatFormulaRows stay at
MODULE scope (stable component identity — the input-remount lesson), and
hydration math is rendered from `@/lib/bread-math`'s `computeBreadTotals`
result — no duplicate baker-percent module was created (single source).

## 8. Quality gates

`pnpm exec tsc --noEmit` → **must exit 0** (runs the project-local compiler via `pnpm`).

- `pnpm lint` → 0 errors (React Compiler lint is on: no setState in
  effects, memo-preservation rules — respect them instead of disabling).
- `pnpm build` → 0 errors (release build into `.next-release`); build also
  regenerates route validator types (run it after route renames before
  trusting tsc).
- `pnpm test` → all green (runs Vitest against the isolated `byte_test` DB);
  mostly pure logic (math, schemas, guards' helpers) with two honest
  additions: `renderToString` render-contract tests for client components
  (no jsdom in this repo — markup is asserted server-rendered) and
  `src/lib/api-integration.test.ts` (Rail 9) — API-LEVEL integration tests
  that call the REAL admin route handlers (promote / bulk / upload cycles)
  against the local Postgres with only the session + revalidate seams
  mocked. The count grows with every rail; the baseline is 531 pre-Rail-9.
- `src/lib/cart-math.ts` + tool math: BigInt beyond float safety is pinned
  by test (10^10 × 99); tsconfig target is **ES2017**, so BigInt LITERALS
  (`10n`) are forbidden — use `BigInt("…")`.
- StrictMode double-render safety: external stores (`favorites-context`,
  `cart-context`) use lazy caches + `useSyncExternalStore` with a constant
  server snapshot → zero hydration mismatch, badge renders only client-side.
- Live QA matrix (manual, curl + browser): login dance via
  `/api/auth/csrf` + `/api/auth/callback/credentials`, role surfaces,
  status codes (307/401/403/404 contracts above), bilingual render spot
  checks. Test accounts: `node prisma/seed-test-accounts.mjs` (P2) prints
  the credential table; seeded emails are namespaced to `@test.byte`.

### 8a. Data provisioning (G1 — the DB is authoritative)

- The **registry** (250 ingredients, nutrition + provenance) is provisioned
  by `prisma/seed-registry-p1.mjs`; taxonomy (verticals, category tree,
  grouped tags) by `seed-taxonomy.mjs` + `seed-tag-groups.mjs`; role-test
  accounts by `seed-test-accounts.mjs`. All idempotent `node prisma/seed-*.mjs`.
- The **JSON-era `db:seed-content`** (`prisma/seed-content.ts`, reading
  `src/data/*.json`) was RETIRED (Rail 6): the R4 admin exists, the DB
  registry is curated, and replaying stale ingredients/tags over curated
  rows could clobber curation. Only `recipes.json` and `articles.json` remain
  as test fixtures; `ui.json` supplies bilingual UI copy. Old ingredient,
  product, tag, and vertical snapshots are not runtime or test inputs.
- DB recovery uses a guarded Prisma JSON/SQL snapshot. `pnpm db:backup` and
  `pnpm db:verify` operate on the Neon development target; `pnpm db:restore`
  replays data only into a temporary schema in the isolated Neon `byte_test`
  database. This is not a complete provider/DDL/media disaster-recovery drill;
  see `docs/BACKUP.md`.

### 8b. Cleanup rails (Rail 1–11 — the hardening pass)

Each rail was verified against the full matrix (tsc → eslint → vitest →
next build) and committed separately. They are additive except where noted.

| rail | change | load-bearing detail |
| --- | --- | --- |
| 1 | `nextAuthSecret()` fail-closed in `users.ts` | an unset/empty secret never falls back to a dev constant — auth refuses to start |
| 2 | `serializeJsonLd` in `@/lib/seo/jsonld` | the ONE escaper for every `<script type="application/ld+json">` block (XSS pin); ~19 LD blocks now build through it |
| 3 | removed `z-ai-web-dev-sdk` dep | dead SDK out of package.json |
| 4 | deleted `/admin/registry` route | `EDITOR_NAV` now points at `/admin/ingredients`; the stale generated `.next/dev/types` validator must be re-generated by `next build` after route deletions |
| 5 | removed `prisma/migrate-users.ts` + `db:migrate-users` | one-shot SQLite→PG script, retired |
| 6 | removed `prisma/seed-content.ts` + `db:seed-content` | JSON-era seed retired (see §8a) |
| 7 | extracted upload validation to `src/lib/upload/validate.ts` | 29 pure cases; the route enforces `magic_mismatch` (magic bytes), `too_large`, `no_file`, `invalid_extension` — error codes: `unauthorized \| forbidden \| no_file \| invalid_type \| too_large \| invalid_extension \| empty_file \| magic_mismatch \| rate_limited \| server_error` |
| 8 | `assertUserEdit` (`src/lib/users/rules.ts`) | self-edit/deactivate guards for the admin users surface; soft-disable = `updateUserAdmin(id, { isActive: false })`, NOT `deleteUserSoft` |
| 9 | `src/lib/api-integration.test.ts` | pseudo-E2E over the real route handlers: promote (sandbox→world→list→delete), bulk edit (`applyBulkOntology` payloads against the real vocabulary), upload (JPEG round-trip + `magic_mismatch` + `too_large`); G1 cleanup — every `rail9-*` fixture deleted in `afterAll` |
| 10 | split `edit-client.tsx` + `ingredients-client.tsx` | see §7a below; public exports re-exported so no import changed |
| 11 | split `bread-builder.tsx` | see §7a; public exports re-exported |


## 9. Ops notes (Windows-local reality)

- PostgreSQL development and the isolated integration-test database run on
  separate Neon projects. Docker Compose is not part of the active Byte path.
  `DATABASE_URL`/`DIRECT_URL` point at the selected PostgreSQL environment.
  Migrations: `pnpm db:migrate` — ONLY when a
  plan explicitly calls for one (data-only changes use idempotent `node
  prisma/seed-*.mjs` scripts).
- `prisma generate` can fail with **ETXTBSY** while the dev server holds
  `query engine` DLLs: stop the dev-server BACKGROUND JOB (never
  `taskkill /F` on unrelated PIDs), regenerate, restart. NEVER delete
  `.next` while a server runs.
- Long commands (>60 s) on the live server are usually waiting on a port or
  a lock — probe `http://localhost:3000` first; an existing responder means
  USE it, don't start a second dev server.
- PowerShell is the shell: curl is `curl.exe`, `$` needs care inside `-c`
  strings (prefer probe FILES over `node -e` one-liners), and JSON request
  bodies go through a temp `@file` to survive quoting.

## 10. Roadmap anchors

**Shipped**: content DB switch (R3-M) · publish-state + ISR engine (R4a) +
public shell snapshot (`buildPublicSiteShellSnapshot`) keeping `(site)` on ISR
while detail routes resolve viewer per-request · optional Redis HTTP REST
adapter (`src/lib/redis.ts`) & SigV4 S3/ArvanCloud/R2 media storage
(`src/lib/storage/s3.ts`) on Neon PostgreSQL · editors + SEO + media (R4b) ·
accounts/guards (R5a) + Iran SMS OTP (`/api/auth/sms/`) + Mobile Bearer JWT &
rotating `MobileRefreshToken` (`/api/v1/auth/`) · BYTE CLUB plans + mock,
ZarinPal (`src/lib/payments/zarinpal.ts`) & Zibal (`src/lib/payments/zibal.ts`)
payment gateways (R5b) · **Live Payable Shop Checkout & Commerce** (ZarinPal +
Zibal gateways, Coupons `src/lib/coupons.ts`, BYTE Club shop perks, shipping
`src/lib/shop-shipping.ts`, 15-minute inventory reservations
`src/lib/shop-order.ts`, Partner & Admin First-Party fulfillments on
`/admin/orders` & `/partner`, plus non-blocking transactional SMS via
`src/lib/sms/transactional.ts`) · C-series UX (profiles, comments moderation,
favorites, sessions) · T-series tools + A.1 · H1–H3 · UX1 shared results
pipeline · UX2 family/variant everywhere · PHASE 3A partners (apply, approve,
submit, publish-gate) · S1 dough-source resolver · **MEGA P1 cart + guest
persistence · P2 role panels + favorites DB + test accounts · P3 calculator
registry + engine** · **COOK MODE** (`src/app/(cook)/recipes/[slug]/{cook,bake,brew,mix}`
via `src/lib/cook/guided-mode.ts` and `guided-mode-page.tsx`, incl. 9:16 story
share card) · Bilingual FA/EN toggle across Admin / Creator / Editor / Partner
panels + standalone `/creator` & `/editor` + `/admin/{orders,messages,ads,analytics,assistant,tools}` ·
Creators & Verifications (`/creators/[handle]`, `/admin/creator`,
`/admin/verifications`) · Referrals (`/join`) · Playlists (`/playlists`,
`/admin/playlists`) · Production Planner Projects (`/tools/production`,
`/api/me/production-projects`) · Admin MFA & Audit Log (`/admin/security`,
`src/lib/admin-mfa.ts`, `src/lib/repositories/admin-audit.ts`) · Email
Verification & Member Profiles (`/verify-email`, `/account/complete-username`,
`/members/[username]`) · Analytics & Tier scripts (`analytics:aggregate`,
`tiers:calculate`).

**Next**:

- **Comments/ratings round 2**: per-variation ratings, rich comment
  threading; the `Comment.status` half already exists.
- **Sentry**: deferred until a DSN exists — `src/lib/logger.ts`
  + the request-id proxy (P5, below) were made drop-in compatible so wiring
  the error-report hook is one call. `NEXT_PUBLIC_*` stays free of
  third-party network calls until then.
- **Observability (P5, shipped):** `src/proxy.ts` (Next 16's successor of the
  deprecated `middleware` convention) attaches `x-request-id` (UUID, echoed
  on the response, propagated from upstream if present); `src/lib/logger.ts`
  emits one JSON line (`level, msg, time, requestId?, ms?, err?`) and
  `reportError()` is the documented Sentry seam — implemented via
  `setErrorReporter()` the day a DSN exists, zero call-site changes.

## 11. Ontology layer (ONT1)

Schema.org JSON-LD has ONE pure source: `src/lib/seo/jsonld.ts` (SEO1a/b/c) —
pages build their structured data ONLY from the repo-resolved contexts
(`getRecipeSeoContext` / `getArticleSeoContext` in `@/data`) through these
builders; a page may do nothing else than drop the result into a
`<script type="application/ld+json">`. Wired: WebSite+SearchAction (shell),
ItemList (/ · /recipes [±vertical] · /log), recipe family/variation
(Recipe + BreadcrumbList + optional FAQPage) and /log/:slug (Article +
BreadcrumbList). `src/lib/seo/validate.ts` is the matching pure validation
suite (round-trip-pinned in `validate.test.ts`) and
[docs/SEO.md](docs/SEO.md) is the strategy + testing-procedure home.
Never `aggregateRating`/`reviewCount` without real data (zero tolerance).

ONT1 promoted **Ingredient from a lookup row to a MASTER ENTITY** and
standing rule: **facets are tag groups, never new tables**.

### Master Ingredient

`Ingredient` gained additive, nullable columns (migration
`ont1_master_ingredient`; G1 — nothing dropped/renamed):

| field | type | role |
| --- | --- | --- |
| `foodonId` | `String?` | FOODON ontology id (`^FOODON:\d{7}$`). **G9: curated data-entry, never seeded, always nullable** — future mapping is a form edit, not a migration. |
| `gtin` | `String?` | barcode (`^\d{8,14}$`), same G9 rule. |
| `densityGperMl` | `Float?` | mass↔volume bridge for later package sizing (`>0`, ≤50). |
| `defaultGroupJson` | `Json?` | `{ "bakery": "FLOURS", "cooking": "BASE", … }` per-vertical default builder group; vocabulary-pruned (§ below), zod-validated on both sides. |
| `verticals` | implicit m2m | the worlds an ingredient belongs to (`_IngredientToVertical`). |
| `tags` | implicit m2m | facet tags carried by the ingredient — **EU-14 allergens live here** (`_IngredientToTag`). |

`Vertical` also gained `subtitleFa/subtitleEn` (the public-facing hero
subtitle). Public flights expose **only** the subtitle pair; the ingredient
ontology fields are admin-flight-only (never sent to the browser on public
pages). All reads/writes go through repository functions
(`@/lib/repositories/taxonomy`, `registry`) — G2.

### Facet axes = tag groups

Recipes already attach tags through the implicit m2m; ONT1 added four
**facet axes** as `Tag.group` values (upsert-seeded, bilingual `_fa/_en`,
existing groups untouched):

| axis | tag group | example values |
| --- | --- | --- |
| diet | `dietary` | vegan, vegetarian, gluten-free, dairy-free, low-fodmap, ketogenic, renal-safe, low-glycemic |
| EU-14 allergens | `allergen` | gluten, crustacean, egg, fish, peanut, soy, milk, tree-nut, celery, mustard, sesame, sulfite, lupin, mollusk |
| cuisine lineage | `heritage` | neapolitan, italian, iranian, levantine, mexican, japanese, french |
| use moment | `occasion` | weeknight, banquet, breakfast, picnic, post-workout |

Pre-existing groups (`main-ingredient`, `season`, `meal-time`, `cost`,
`article-type`, `hydration`) stay as they were. **Adding an axis is a seed
edit, not a schema change.**

### Data-entry rules (G9 / G10)

* **G9** — `foodonId`/`gtin` are open slots: the schema accepts them, the
  UI edits them, the seed never writes them. Mapping the registry to
  ontology references is later data-entry, requiring no migration.
* **G10** — an ingredient is never free text. `verticalIds` and
  `allergenTagSlugs` are resolved against the actual Vertical/Tag registries
  (unknown ids silently pruned on write); `defaultGroupJson` values pass
  `pruneDefaultGroups()` against the builder vocabulary in
  `@/lib/admin/vertical-builders`. Sandbox ingredients created during formula
  entry stay flagged for later mapping rather than being deleted.
* The single zod source is `src/lib/schemas/ingredient.ts` — the ingredient
  and vertical API routes validate payloads with it, and the read side reuses
  its pure projectors (`projectIngredientOntology`,
  `projectVerticalSubtitle`, `pruneDefaultGroups`). `ingredient.test.ts`
  pins the patterns, density bounds, and pruning.

### Ops

Current development backups are logical data snapshots. `pnpm db:backup`,
`pnpm db:verify`, and `pnpm db:restore` follow the Docker-free workflow in
[docs/BACKUP.md](docs/BACKUP.md). Restore verification proves data replay and
row-count parity in the isolated test database; it does not prove provider,
schema, extension, role, or media recovery.

### Registry seed (REG1a / REG1b / REG1d / REG1e — final)

`prisma/seed-registry-p1.mjs` loads the owner-provided registry parts —
`prisma/data/registry-p1.json` (53), `registry-p2.json` (57),
`registry-p3.json` (71) and `registry-p4.json` (59), all through **one code
path and one rule set** (`node prisma/seed-registry-p1.mjs [path/to/part.json]`),
taking the registry 10 → 63 → 120 → 191 → **250** ingredients — the final
target. Part 4 completes the cooking/health pantries (grains, rices, noodles,
breads, dairy, produce, proteins); like part 3 it adds no curated waterFactor
row and carries full nutrition on every record, so after REG1e only the ten
pre-REG1a originals remained NULL (subsequently filled to 250/250 with 0 NULLs
by ONT3b below). Its 59 slugs have
zero overlap with parts 1–3, so every record lands NEW (59 created / 0 merged,
0 pruned, 0 density fixes, 0 skipped tags); a re-run is all-MERGE at a stable
250.

> **REG1e data correction (owner ruling, same as REG1b.5):** the part-4
> `crackers` row arrived declaring `bakery: OTHER` — the one token bakery's
> vocabulary rejects (R2b-1) and the REG1b.5 ruling pinned as a hard failure.
> Its siblings in the same part (`breadcrumbs`, `panko` — same grain/cooking
> shape) already use `bakery: ADD-INS`, so the row was corrected to match
> rather than pruning the group. No exception list was reintroduced: the G10
> full-strength pin still asserts zero violations for every part.

* **Idempotent by construction** — `upsert` on the slug key; an exact slug
  match is an UPDATE (a second run is all-updates, counts stable), while a
  near-duplicate (`olive-oil` vs `olive-oil-extra-virgin`) is a NEW row the
  editor reconciles later. A post-load duplicate-slug check fails the seed.
* **G10 gates** — every `groups[v]` token is pruned against
  `INGREDIENT_GROUP_VOCAB`; the seed carries a `VOCAB_MIRROR` literal because
  it is plain `.mjs` and cannot import the `.ts` module, and
  `registry-seed.test.ts` asserts the two are **equal** so they cannot drift.
  Tags are **reference-only**: existing `Tag` rows are connected by slug,
  unknown slugs are skipped and warned, never minted.
* **G1 honesty** — absent nutrition is written as `NULL`, never 0; an
  explicit source `0` is kept as `0` (an honest zero is data — the REG1b
  part carries 28 of them, e.g. beef carbs/fiber).
* **Density law** — every `unit = "ml"` row must carry `densityGperMl`;
  a missing one is set to `1.0` and logged, and a post-load assertion fails
  the seed if any ml row escapes without a density. Solids stay `NULL` — a
  fake density on a solid would corrupt the mlg kitchen conversion.
* **Known gap (REG1b.5: resolved)** — bakery's vocabulary has no `OTHER` by
  design (R2b-1: a bakery row must classify into a real dough role) while the
  `BAKERY_GROUPS` palette does offer `OTHER`. Four REG1b rows (potato,
  barley, oats, corn) arrived declaring `bakery=OTHER` and were pruned — they
  stayed in the bakery world and rendered `OTHER` through the type-fallback,
  so nothing looked broken, but the declared curation was dropped. The pairs
  were temporarily pinned as `pruneExceptions` (a NEW violation failed the
  build); the owner then corrected the four to `bakery=ADD-INS`, the seed
  re-ran with `pruned groups: 0`, and the exception list is REMOVED — the
  rule is back to full strength.

**REG1b.5 — curated waterFactors + two live findings.** The owner ruled six
factors (data-entry, G1-honest): `milk-whole-pasteurized` 0.87 ·
`low-fat-milk` 0.91 · `egg-whole-fresh` 0.74 · `butter-unsalted` 0.16 ·
`heavy-cream` 0.55 · `yogurt` 0.85; every other row keeps the 1.0 default.
They live in a `WATER_FACTORS` map in the seed, applied by a registry-wide
`applyWaterFactors()` pass after the record loop (not per-record): the map
spans both parts — milk/egg/butter/heavy-cream are part 1, low-fat-milk/
yogurt part 2 — so a pass bound to the loaded part would leave drift
unrepaired whenever only one part is re-run. Rows outside the map are never
touched (an admin-curated factor elsewhere survives a re-seed), and the pass
re-reads the rows and fails the run if a write didn't land.

* **FINDING 1 — REG1c: RESOLVED by owner ruling (gate widened to the group).**
  `bread-math` used to count a row's water contribution only when its registry
  `type` was `"water"` (the legacy Bread Builder's own convention:
  `liquids → types: ["water"]`). All six curated rows are `dairy`/`protein`/
  `fat`, so the values were stored and registry-visible but contributed
  nothing — live, 100 flour + 50 milk showed `hydration (total) 0.0%`. The
  ruling widened the gate from the registry `type` to the row's resolved
  **bakery group `LIQUIDS`**, weighted by `waterFactor`: water counts at 1.0,
  milk at 0.87; a FATS/ADD-INS/FLOURS row never counts no matter its factor.
  `MathRow` gained a `group` field that the three call sites fill via
  `groupOfIngredient` (bakery/pastry builders + the legacy Bread Builder), so
  the single source of truth is the same vocabulary the group chips use — a
  water-typed row still resolves to `LIQUIDS` through the type fallback, so
  nothing regressed (`hydration (water)` still means pure-water rows, factor
  1.0). Live after the fix: 100 flour + 50 milk → `hydration (total) 43.5%`,
  and barbari (water-only) is unchanged at 56.0% on both chips. Pinned as the
  four ruling cases in `bakery-builder.test.tsx`.
* **FINDING 2 — REG1c: RESOLVED (`set`→`connect` on the create path).** The
  bug: `ontologyPatch` emitted `verticals: { set: [...] }` (correct for the
  UPDATE path) and `createIngredientFull` spread that same patch into a Prisma
  **create**, where `set` is invalid — any create carrying worlds (or allergen
  slugs) threw a 500. The patch now takes a `mode` and emits `connect` on
  create / `set` on update, at the one place it is built; the shape contract is
  pinned in `taxonomy.test.ts`. Live after the fix: POST with `verticalIds` →
  201 and the row carries `verticalIds: ["bakery"]`; POST without (the
  regression guard) → 201; POST with `defaultGroupJson` → 201. The old registry
  create (`createRegistryIngredient`) writes no relations, so it was never
  affected.

The pure rules (`fixDensity`, `pruneGroups`, `selectTags`, `nutritionOf`) are
**exported and imported by the test** — one implementation, so the suite can
never agree with a buggy copy.

### Import pipeline addendum (ONT3a — fetch & stage, no DB writes)

The registry's per-100g nutrition is seeded from the data parts, but the ten
pre-REG1a originals (`bread-flour`, `farina-00`, `olive-oil`, `water`, …)
still carry NULL nutrition. ONT3a closes that gap from an authoritative
source — USDA FoodData Central — in a **read-only** stage:

`prisma/import-usda.mjs` → **fetch** each live `Ingredient.nameEn` against the
FoodData Central v1 API (`GET /fdc/v1/foods/search?dataType=SR%20Legacy` then
`GET /fdc/v1/food/{fdcId}`), **stage** the panel to
`prisma/data/ingredient-import-candidates.json`, and stop. Nothing is written
to the registry: the script asserts the `Ingredient` count is identical
before and after, and the candidates file is the queue ONT3b will review and
approve.

* **Two payload shapes, one parser** — the search payload carries FLAT
  nutrient rows (`{nutrientId, value, unitName}`), the details payload NESTS
  them (`{nutrient: {id, unitName}, amount}`). `parseNutrients` accepts both
  (so a failed details fetch falls back to the search payload without a code
  path change) and maps the five canonical ids (1008 Energy, 1003 Protein,
  1005 Carbohydrate, 1004 Total lipid, 1079 Fiber) to the panel.
* **G1 in the import too** — SR Legacy values are per 100 g by USDA
  convention (no portion math). Absent nutrients stage as `null`, never 0; a
  nutrient in a unit we don't handle (e.g. energy in kJ) stages as `null`
  rather than being converted by an invented factor. `mg` is converted to g
  (÷1000), the only unit arithmetic.
* **Match quality is pinned, not eyeballed** — `pickBestMatch` prefers an
  EXACT description match over the API's own relevance order (exact beats
  close); no hits → `none`. The triple is staged per candidate so ONT3b can
  sort exact-first and human-review the closes.
* **Cache, never re-pay** — details responses land in `.cache/usda/usda-<fdcId>.json`
  and searches in `.cache/usda/search-<slug>.json` (both gitignored);
  `--refresh` bypasses. Transient failures (429 / 5xx / transport) retry with
  exponential backoff.
* **The key** — `USDA_FDC_KEY` lives in `.env` (gitignored, never committed);
  a missing key prints an OWNER ACTION and exits without touching the DB.
* **Pinned** — `src/lib/importers/usda.test.ts` pins the parser (both shapes,
  partial→null, header rows, mg→g, kJ→null), the matcher (exact-beats-close,
  none, case/whitespace), the cache-key purity, and the env parsing
  (quote-stripping). No network, no DB in the suite — same rule as the seed.

### Import pipeline addendum (ONT3b — apply the staged panel, NULLs only)

`prisma/apply-usda-nutrition.mjs` closes the loop: it reads ONT3a's staged
candidates and fills the nutrition panel **only on rows whose
`caloriesPer100g` IS NULL** (the ten pre-REG1a originals) — the ~240 seeded
panels are never touched, and no ingredient is ever created. The decision is
one pure function, `resolveApplication`: **owner OVERRIDES win**, else a
staged candidate with `matchQuality` exact|close applies, else the row stays
NULL for manual review. The run is idempotent (a second pass finds no NULL
rows and writes nothing) and it self-proofs: row-count guard (no creates) +
NULL-count guard (the remaining NULLs must equal the manual-review list).

* **Provenance columns** — the additive migration `ont3b_nutrition_provenance`
  adds `nutritionSource` ("usda-sr-legacy" | "manual") and
  `nutritionUpdatedAt` to `Ingredient`; every touched row carries both, so a
  curator can always ask "who filled this and when". The panel stays the
  source of truth for known-vs-unknown — `NULL` means unknown, an explicit
  source `0` means a verified zero (water/sea-salt are all-zero by owner
  ruling, not by absence).
* **The two overrides are honest provenance, not USDA** — the staged matches
  for `water` (19 kcal, 2.6 protein — matched a food that isn't water) and
  `sea-salt` (717 kcal, 81 g fat — matched a food that isn't salt) were
  provably wrong, so the owner ruled all-zero panels and they are stamped
  `nutritionSource: "manual"`, not "usda-sr-legacy". Marking an owner ruling
  as USDA data would be false provenance (G1).
* **Audit ledger** — each run writes `prisma/data/ingredient-import-ledger.json`
  (applied / overridden / manual-review with reasons), so the apply is
  replayable and reviewable after the fact.
* **The API exposes it** — `IngredientWithUsage` + the admin ingredient
  projection carry the panel and provenance now (additive; the registry page
  and the pickers ignore the new fields).
* **Pinned** — `src/lib/importers/apply-usda.test.ts` pins the decision order
  (override > exact > close > review), the panel mapping (absent → null,
  explicit 0 stays 0), and the exact override set. No network, no DB.

**Registry nutrition after ONT3b: 250/250 rows carry a per-100g panel; 0
NULLs.** The 13 ONT3a `matchQuality: none` rows (doogh, labneh, mascarpone,
polenta, farro, freekeh, panko, breadcrumbs, beetroot, rosewater-golab,
persian-reshteh, herb-tareh-persian-leek, chia-seeds-badrang) already carry
their seeded Gemini nutrition and were untouched — they remain the
future manual-map queue for anyone wanting USDA cross-verification.

## 12. Vertical-aware ingredient picker (R2a)

**One pure rule source:** `src/lib/admin/ingredient-filter.ts` —
`filterIngredientsForVertical(items, vertical, query?)` keeps an ingredient
when its `verticals` include the target world OR the `shared` sentinel;
anything else stays invisible UNLESS a name `query` (either locale) pulls it
in — the escape hatch, never the default. `sortByRelevance(items, vertical)`
orders: direct world hit → shared → others, alphabetical by `nameFa` inside
each rank. Honesty rule: a picker NEVER shows irrelevant ingredients by
default; the "ALL WORLDS" toggle is how a curator reaches a misclassified
row.

**Data plumbing (all additive):** `getRegistries()` ingredients now carry
`verticalIds: string[]` (flattened from the ONT1 m2m); the admin ingredient
flight carries `tagSlugs`/`tagGroups` for the facet filter. No migrations,
no schema changes.

**Wired surfaces:**

* **Bread Builder** (`/admin/recipes/[id]/editor/bread-builder.tsx`) — both
  pickers (grouped `GroupBlock` + `FlatFormulaRows`) receive the
  vertical-filtered, relevance-sorted list; each dropdown row shows
  bilingual name + `type` chip + world chips. Create-on-type auto-joins the
  recipe's current world (the editor passes the LIVE `base.verticalId`), so
  a new row is never left unmapped (§11 "flagged for later mapping" gets
  its first mapping from context instead).
* **Admin ingredients page** — URL-backed chips
  (`/admin/ingredients?vertical=bakery&tag=gluten`): world chips
  ALL · real verticals · SHARED, plus a secondary tag filter generated from
  the groups PRESENT on the visible rows (dietary/allergen/heritage/occasion
  ordered first — no dead chips). SHARED = sentinel or an ingredient
  covering every world.
### Known limit: the legacy form and the live-typing gap

* **The legacy standalone per-variation form**
  (`recipes/[id]/[variation]/edit`) lists registry ingredients unfiltered —
  it has no vertical context; the unified editor's BUILDER tab is the
  picker of record.
* **Live typing is not curl-verifiable.** The builder surfaces are
  client-mounted: the recipe edit page server-renders only the shell, and
  the picker's dropdown markup appears after hydration. So the UI1 pins
  live in the suite — the pure function against REAL registry values, and
  `PickerResults` via `renderToString` — not in an HTTP check. No jsdom in
  this repo (no new deps), so the interaction layer itself is not
  event-tested either; it is standard React state plus the pinned pure
  function.

### Fuzzy search (UI1)

**One pure rule source:** `src/lib/admin/ingredient-search.ts` —
`searchIngredients(query, items, vertical, opts?)`. It replaces the
per-builder Radix `<Select>` (whose only "search" was native
type-to-navigate) in **all six dedicated builders** with one shared
client component, `editor/ingredient-search-picker.tsx`.

Ranking (first match wins, then sorted within rank by vertical relevance →
`nameFa`): **exact** (slug/`nameFa`/`nameEn` equals) → **prefix** →
**substring** → **fuzzy**. Bilingual throughout; highlights return escaped
HTML strings wrapping the matched range in `<mark>` (the query is user
input — a raw `<b>` in a name never injects).

Three deliberate design points, each load-bearing:

* **The fuzzy step is approximate-SUBSTRING with a query-scaled budget.**
  Plain whole-name Levenshtein cannot reach the typoscript case:
  "gogje" sits 0 edits from the "گوجه" window of the romanized
  "گوجه‌فرنگی" but 7 from the whole name — so the DP's first row is zeroed
  and a match may begin anywhere. And a fixed ≤ 3 would match ANY 3-char
  query against any 3-char window ("xyz" would hit everything), so the
  budget is `min(3, ⌊query/2⌋)`. The Persian→Latin romanization table is
  the bridge that lets a Latin keyboard reach a Persian name.
* **An empty query keeps the strict R2a default; a typed query searches
  every world.** This is the audit finding that shaped the feature:
  گوجه‌فرنگی is scoped to cooking+health ONLY, so the task's headline pin
  — find it by typing from the BAKERY builder — is impossible under strict
  scoping. Vertical membership survives as the in-rank tiebreak
  (`verticalRelevance`, exported from §12's filter), so in-world matches
  still surface first. The ALL WORLDS toggle widens the empty-query
  default, exactly as before.
* **Query state lives in the picker component, not the builder** — a
  keystroke would otherwise re-render the whole formula table and its live
  math.

Results cap: `MAX_RESULTS = 20` for a typed query (perf + dropdown sanity);
the empty query stays uncapped (existing behavior — bakery 79, cooking
184). `excludeIds` (formula rows already used) apply BEFORE the cap so the
list still fills. Perf: 250 ingredients, a broad query → ~2–4 ms measured,
pinned under 50 ms.

The bilingual no-matches state ("No matches · هیچ نتیجه‌ای") points at the
builder's existing "…or new name (creates)" field — create-on-type is
untouched by UI1.

### Sandbox promotion queue (UI2)

A sandbox ingredient is one with **no vertical** — created on-type in a
builder (R2b-6), it is invisible to every vertical picker until a curator
assigns it a world. UI2 gives that curation a home instead of relying on
finding the row by accident.

* **The queue** is a second tab on the ingredients manager
  (`/admin/ingredients`): "Promotion queue · صف ارتقا". Its rule is the pure
  `needsMapping(row) = row.verticalIds.length === 0`, so the badge count and
  the list are one derivation. The empty state says so bilingually; the
  queue's rows carry PROMOTE and DELETE (delete goes through the same
  confirmation the registry uses, and the server still blocks an in-use row).
* **The promotion dialog IS the edit dialog** — one form, one PATCH payload
  builder (`patchPayloadFromDraft`), one save path. Promoting is just editing
  a row that happens to have no world; the title and the toast differ, the
  contract does not. G2: there is no second dialog to drift from the first.
* **Dialog fields** — names, type, unit, water factor; density (REQUIRED when
  unit is `ml` — a volume unit with no density is unsolvable, and none is
  invented, G1; otherwise the field is hidden but a stored value survives a
  save); verticals (multi-select chips); default group per selected vertical
  (vocabulary-checked); allergens **and dietary** chips; the per-100 g panel
  (kcal/protein/carbs/fat/fiber, all optional — an empty side means UNKNOWN,
  never 0).
* **Dietary tags are a facet, not a second relation.** Allergen and dietary
  slugs resolve against their own tag group (G10: unknown slugs are pruned,
  never invented) and are MERGED into the one tag m2m in `ontologyPatch` —
  the load-bearing detail: saving one facet used to silently drop the other.
* **Provenance stays honest.** A panel filled through this dialog is stamped
  `nutritionSource: "manual"` (not `usda-sr-legacy`) with `nutritionUpdatedAt`
  — the column pair ONT3b added; the panel is the source of truth for
  known-vs-unknown, the label for who said it.
* **The used-ingredient second chance.** Saving an ingredient that formula
  rows are built on changes all of them (hydration math embeds its factors),
  so a usage count > 0 intercepts the save with "Used in N recipes —
  continue?" before the PATCH lands. Deleting is blocked outright while in
  use (the registry's pre-existing rule).

No new deps, no migrations (all columns existed post-ONT3b; the diet facet
rides the existing tag m2m). The interactive cycle is verified live against
the API (create a world-less row → queue → PATCH a world + panel → drained),
and the contract is pinned in the suite: `needsMapping`,
`patchPayloadFromDraft` (nutrition ships as numbers|null, both tag facets
ship), the `PromotionQueue` render markup, and the allergen+dietary merge.
Since Rail 9 the full cycle is additionally pinned at the ROUTE level
(`src/lib/api-integration.test.ts`, §8b/§8a files table). All the queue's
components live in their own files post-Rail 10 (§7a) —
`promotion-queue.tsx` / `bulk-bar.tsx` — re-exported from the shell, so the
import contract above is unchanged.

### Bulk edit (UI4 — the conservative mass-ontology writer)

`src/lib/admin/bulk-edit.ts` is the ONE pure rule source; the ingredients
manager selects ≥1 registry row and renders `bulk-bar.tsx` (state lives in
the shell, policy lives in the pure module). Owner-confirmed policy:

* **verticals: ADDITIVE UNION** — an existing world is never removed.
* **groups (`defaultGroupJson`): FILL-ONLY by default** — an existing
  curated entry for a vertical is never overwritten; `overwrite` is an
  explicit opt-in checkbox, confirmed in the dialog before apply. Merged
  maps always pass `pruneDefaultGroups(vocab)` (same normalization the
  repository applies).
* **tags: APPEND + dedupe, never remove.** The write path SETS the tag m2m
  from the two facet arrays (allergen + dietary), so a row carrying tags
  OUTSIDE those facets cannot be tag-edited without dropping them — such
  rows are SKIPPED for the tag portion and reported honestly
  (`tagsSkipped`), while their verticals/groups still apply.
* Every applied row PATCHes through the SAME
  `/api/admin/ingredients/:id` endpoint the editor uses (identical
  validation + revalidation); vocabulary tokens resolve against
  `INGREDIENT_GROUP_VOCAB` for the CHOSEN worlds only
  (`bulkGroupsForSelectedVerticals`).
* Pinned in `bulk-edit.test.ts` (16 cases) and exercised end-to-end in the
  Rail 9 route-level integration tests.

### Public calories (UI5 — computed nutrition on the public flights)

One pure source: `src/lib/recipe-nutrition.ts` (`RecipeNutrition` /
`RecipeCalorieSummary` math, G3/G4) — no DB, no React, no request context;
the public recipe page, the list page and vitest share it, and
`src/lib/repositories/nutrition.ts` owns the Prisma reads
(`getRecipeNutrition(slug)` per-recipe, `getRecipeNutritionIndex()` for
list badges). Grams per row are MODE-AWARE (§5 measure semantics): bakers
mode divides the target dough mass by Σpct; standard rows convert by
`toGrams(unit)` × the ingredient's `densityGperMl` (1.0 water basis when
unset); ratio rows scale parts × grams-per-part (`partsToGrams` rule).

G1 honesty is the contract: an ingredient with NULL calories never
contributes and never becomes 0; a row without a mass-meaning unit is
skipped AND disclosed; partial coverage is reported (`covered/total`),
never rounded up to "complete"; per-serving is NULL when servings ≤ 0.

Renderers: `components/recipe/recipe-nutrition.tsx` —
`RecipeNutritionCard` (recipe detail header, full macro panel) and
`KcalBadge` (list-card chip). Both render server-side (SSR), zero-hydration
(pinned in `recipe-nutrition.test.tsx` / `recipe-nutrition.test.ts`), and
the recipe pages' headers/list cards pass the summary straight through.

### Vertical builders (R2b extraction)

The BUILDER tab dispatches on the LIVE vertical (`recipe-editor.tsx`):
**`bakery` → `BakeryBuilder`** (`editor/bakery-builder.tsx`, R2b-1) — a
dedicated surface owning the bakery vocabulary ONLY: BAKERY.FORMULA single
table with the 8 group chips (incl. OTHER), the lone flour LOCKED as the
100% base (blends of ≥2 stay editable under the red Σ≠100 alarm), grams
per row, the full bakery LIVE SUMMARY (FLOUR Σ · HYDRATION · SALT · YEAST ·
PER PIECE · TOTAL) and the CRUMB empty state; saves always write
`measureMode: "bakers"`. **Every other vertical renders the surface its
extraction owns (R2b-2 pastry ✓, R2b-3 cooking ✓, R2b-4 health ✓, R2b-5
coffee/drinks ✓ — all six dedicated). `BreadBuilder` REMAINS IN SERVICE as
the permanent fallback for unknown or future vertical ids (it pairs with
`getBuilderConfig`'s bakery-shaped default) and as the host of the legacy
per-variation MEASURE.SYS form its extracted siblings inherited.**
Formula-row shape and the `/api/admin/variations/:id/formula` contract are
UNCHANGED; the family section islands (SCHEDULE…TEMP_GUIDE) stay where
they always lived — `edit-client.tsx` (FAMILY tab), gated by
`getBuilderConfig(vertical).sections`.

**R2b-2 — `pastry` → `PastryBuilder`** (`editor/pastry-builder.tsx`).
Pastry is not bread: the surface speaks MIX/BAKE and renders NO fermentation
vocabulary (no preferment block, no starter hydration; LEAVENERS = chemical
leavening only — the registry `leaven` type maps to OTHER in pastry, not
LEAVENERS). It owns the pastry palette instead: an 11-group vocabulary
(FLOURS · SUGARS · FATS · EGGS · DAIRY · LIQUIDS · LEAVENERS · FLAVORINGS ·
FILLINGS · TOPPINGS · OTHER — `INGREDIENT_GROUP_VOCAB.pastry`, its own list,
not bakery's seven) and the **RATIO READOUTS**, its signature:
SUGAR:FLOUR · FAT:FLOUR · EGG:FLOUR computed from GROUP sums as `0.85 : 1`,
absent groups reading `—`. The LIVE SUMMARY is mass/yield/oven
(TOTAL MASS · YIELD COUNT · PER PIECE · OVEN TEMP/TIME + ratio chips) —
never hydration. Oven temp/time edit `variation.bakingProfile`
(`.tempC`/`.timeMin`/`.note`); yield edits `targetPieces` ×
`targetWeightPerPieceG`; saves write `measureMode` from
`getBuilderConfig("pastry").mode` (= "bakers").

**R2b-3 — `cooking` → `CookingBuilder`** (`editor/cooking-builder.tsx`).
Cooking has NO dough math — the surface forbids BAKER'S %, flour locks,
Σ% verdicts, hydration/ferment/starters outright (pinned absent in the
render contract). KITCHEN.FORMULA renders AMOUNT + UNIT per row (unit
palette `g · ml · piece · cup · tsp · tbsp` from the @/lib/units registry)
— the amount simply LIVES in the `bakersPct` column under
`measureMode:"standard"`, the exact storage semantics the generic flat
rows already used, so the save contract stays unchanged. The 10-group
kitchen vocabulary (PROTEIN · VEGETABLES · BASE · SAUCE · LIQUID · FAT ·
SEASONING · HERBS · GARNISH · OTHER — `INGREDIENT_GROUP_VOCAB.cooking`)
replaced the old BASE/ADD-INS/SERVE clone. The LIVE SUMMARY is
weight-first: **Σ WEIGHT** through ONE documented rule
(`kitchenSummary`: mass rows pass through; volume rows convert on the
registry water basis — ml≈1 g, tsp 5 g, tbsp 15 g, cup 240 g — times the
ingredient's curated `densityGperMl` WHEN present (oil 100 ml → 92 g);
COUNT rows are EXCLUDED from the grams and disclosed as "+N count-only"
instead of being silently grammed), **PER SERVING** (÷ family `servings`,
0 → `—`, never NaN) and SERVINGS · PREP+COOK read from the family fields.

**R2b-4 — `health` → `HealthBuilder`** (`editor/health-builder.tsx`), the
R2b-HF contract in code. A clinical surface: `MODE: CLINICAL`,
CLINICAL.FORMULA (AMOUNT + UNIT, standard mode — the amount again lives
in the `bakersPct` column), the 8-group EU palette (PROTEIN · PRODUCE ·
GRAINS · DAIRY · FATS · SWEETENERS · FLUIDS · OTHER — flour is a GRAIN
here, never a dough metric) and three clinical panels:
- **MACRO MATH** — `rowMacros` (grams × per-100g ÷ 100),
  `nutritionSummary` (sums ONLY covered rows; `covered/total` + `pending`)
  and `perServingMacros`. Post-ONT3b all **250/250** registry rows carry a
  per-100g panel (0 NULLs); the HONEST EMPTY STATE contract remains enforced
  for any newly created/sandbox ingredient whose nutrition columns are `NULL`
  (renders `—`, never a 0-lie, and discloses partial coverage via
  `covered/total` + `pending`).
- **ALLERGEN ALERTS (EU-14)** — allergen tags carried by the chosen
  ingredients; the EU-14 CLASS IS DECIDED SERVER-SIDE (`allergenTagSlugs`
  in both payload paths — ingredient tags join with `group`), so the
  first SSR paint already tells the truth; client-added rows fall back to
  the post-hydration registries.
- **DIETARY CONFLICT CHECK** — the R2b-HF dietary axis enforced:
  `dietaryConflicts(recipe tagSlugs, present allergens)` against
  `DIET_ALLERGEN_CONFLICTS` (gluten-free↔gluten, dairy-free↔milk,
  vegan↔egg/fish/crustacean/mollusk/milk, vegetarian↔seafood); dietary
  slugs outside the map are PRUNED, never minted into constraints (G10).
  Conflicts render a red bilingual row and **WARN, NEVER BLOCK** — saving
  stays the editor's judgment (pinned in the render contract).
Forbidden here (pinned): BAKER, HYDRATION, FERMENT, STARTER, PREFERMENT,
Σ FLOUR, PASTRY.FORMULA, KITCHEN.FORMULA, BREW, SERVE PARAMS.

**R2b-5 — `coffee` → `CoffeeBuilder`** (`editor/coffee-builder.tsx`) and
**`drinks` → `DrinksBuilder`** (`editor/drinks-builder.tsx`) — the two bar
surfaces, both standing on ONE shared ratio core
(`builder-formula.ts`: `partsToGrams` · `ratioSummary` ·
`defaultScaleGperPart`) so the math cannot drift between them. A ratio
recipe stores PARTS in the `bakersPct` column with `unit: "part"` (the
registry's locked ratio unit — never offered in a unit select) and scales
to grams with a single number: **grams per 1 part**, defaulting to the
variation's `targetWeightPerPieceG` when positive, else 100. The surfaces
own the glass, not the math:
- `MODE: RATIO` + live chips **TOTAL PARTS · SCALE · TOTAL GRAMS** and the
  per-ingredient **share %** (mono chips; 0 total → `—`, never NaN).
- `BARISTA.FORMULA` / `MIX.FORMULA`: `# | INGREDIENT [reg✓|sandbox] |
  GROUP | PARTS | = GRAMS | ↕✕` — the grams column recomputes on every
  keystroke; saves write `measureMode: "ratio"` + the locked parts unit
  and preserve `ratioLabel`.
- **BREW / SERVE readouts** come from the family JSON fields the
  BREW_PARAMS / SERVE_PARAMS islands edit (display-only here, parsed
  defensively): `brewParamsJson` `{temp_c, time_min, grind_fa/en,
  ratio_label}` → `brew medium-fine · 93°C · 4m`; `serveParamsJson`
  `{glass_fa/en, ice, serve_temp, note_fa/en}` → `serve Highball · ice ·
  iced`. Missing or malformed → `—`, never invented.
- The palettes: coffee 8 (BEANS · WATER · MILK · SWEETENERS · SYRUPS ·
  SPICES · ICE · OTHER), drinks 9 (BASE · JUICES · SYRUPS · HERBS ·
  SPICES · SODA · ICE · GARNISH · OTHER). Water resolves by type into
  WATER/BASE; an uncurated bean or syrup falls to OTHER, never a guess
  (G1/G10). The flours' stale `coffee:BASE` curation is pruned by the
  vocabulary at runtime → OTHER (flour is not a coffee row).
- **ZERO-PROOF HONESTY**: the platform is non-alcoholic — there is no ABV
  or spirit-metadata vocabulary in the schema, the registry, or the
  surfaces, and none is ever implied (the absence is pinned in the render
  contract: `/ALCOHOL|ABV/i` fails the build, not production).
Forbidden here (pinned): BAKER, HYDRATION, FERMENT, Σ FLOUR,
PASTRY.FORMULA, KITCHEN.FORMULA, CLINICAL.FORMULA, ABV, ALCOHOL.

**R2b-6 — UNIFIED SANDBOX mode across all six builders**
(`editor/sandbox-row.tsx`, shared). The audit corrected the premise:
FormulaItem has **no sandbox columns** — `ingredientId` is required and
FK'd, there are no sandbox-name columns, and no `needsMapping` flag exists
anywhere in the schema. A sandbox row is a row whose **INGREDIENT is
UNCURATED**: created ad-hoc and belonging to no world (`verticalIds`
empty). "Needs mapping" is therefore **derived** (`builder-formula.ts#
needsMapping`) from the ingredient's own ontology state, never stored on
the row — which is what makes it survive reloads. (The previous badge,
`registryIds` membership against the loaded registry bundle, was
session-state only: `getRegistries` loads every ingredient, so an ad-hoc
row silently flipped to reg✓ after reload. That badge and its `useMemo`
are gone from all six builders.)
- **ONE wording pair, six headers**: `SANDBOX_TOGGLE` ("REGISTRY ⇄ SANDBOX ·
  رجیستری ⇄ سندباکس") sits in the same place in every header, default
  REGISTRY. SANDBOX mode swaps the registry picker for the inline editor —
  name FA + name EN (both REQUIRED, CharMeter), amount, unit select
  (kitchen palette; ratio worlds LOCK to `part`), group select (that
  vertical's palette) — adding a row via `useSandboxRow`.
- **G10 — never free-text into the registry**: the create POST writes a
  vocabulary-token group (`defaultGroupJson`) but assigns **NO world**, so
  the ingredient stays uncurated and the row keeps its badge until **ONT3b
  owns promotion** (world assignment + ontology mapping). The row badge is
  the muted `◈ needs mapping · نیاز به نگاشت` chip (a queue item, not an
  error); sandbox names are editable inline (`PATCH /api/admin/ingredients/:id`,
  registry-wide — the ingredient is in use by this row); deletion is the
  builders' existing row-remove. **Sandbox rows participate in EVERY
  summary exactly like registry rows** — bakery Σ, kitchen Σ-weight,
  clinical kcal, ratio shares (pinned per builder in vitest).
- The save contract is UNCHANGED (ingredientId min-1 is still required):
  names/group ride the Ingredient, amount/unit/mode ride the row, so the
  round-trip is the same PUT every mode already used — verified live in
  bakers/standard/ratio, with `needsMapping` still true after reload
  (verticalIds empty is persisted data, not view state).

**The shared pure layer** (`src/lib/admin/builder-formula.ts`) is the
referee every extracted builder inherits: `applyFlourLock` (lone flour → the
immutable 100% base; blends stay editable), `flourVerdict` (the one
Σ-flour wording, green/red), `groupOfIngredient` (curated
`defaultGroupJson` → per-vertical registry type map → OTHER; curated values
outside the vertical's vocabulary are REJECTED per G10; in cooking, flour's
type fallback is BASE — a breading role, never a dough metric),
`pastryRatios`/`ratioReadout`, the kitchen mass trio
`kitchenGramsOf`/`kitchenSummary`/`perServingChip`, the clinical trio
`rowMacros`/`nutritionSummary`/`perServingMacros` and the
`dietaryConflicts` referee, the shared ratio core
`partsToGrams`/`ratioSummary`/`defaultScaleGperPart` (both bar surfaces),
the sandbox derivation `needsMapping` (uncurated = no world; ONT3b owns
promotion), and `builderSurfaceForVertical` — the dispatcher mapping itself
(`bakery` · `pastry` · `cooking` · `health` · `coffee` · `drinks` ·
`generic`), consumed by `recipe-editor.tsx` and pinned in vitest (all six
dedicated surfaces + the unknown-id fallback). The group-curated `defaultGroups` ride TWO payload paths — `getRegistries()`
(R2b-1) and the formula row's ingredient in `getAdminRecipe()` (R2b-2) —
both pruned against the vocabulary; `densityGperMl` joins both paths in
R2b-3 for the kitchen conversion, nutrition facts + `tagSlugs`/
`allergenTagSlugs` (server-classified EU-14) join them in R2b-4, and
`verticalIds` joins the formula-row path in R2b-6 so the sandbox badge is
decided SERVER-SIDE (the registries bundle loads client-side after
hydration — a view-state derivation could not render in SSR).

### Health: cross-cutting + specialized (R2b-HF)

Two axes, never conflated:

* **SPECIALIZED** — `verticalId = "health"` holds ONLY content ABOUT
  health: clinical guides, allergen protocols, meal-plan medicine. The
  vertical's shipped wording (seed-taxonomy.mjs, idempotent upsert):
  «تغذیه بالینی و رژیم‌درمانی» / "Clinical nutrition & therapeutic
  dietetics" — tagline AND subtitle; `id`/`color` untouched.
* **CROSS-CUTTING** — dietary needs are the `dietary` TAG GROUP (vegan,
  vegetarian, gluten-free, dairy-free, low-fodmap, ketogenic, renal-safe,
  low-glycemic) that rides on content in its TRUE vertical. A dietary tag
  NEVER reassigns a recipe.

| Content | True home | Facet |
| --- | --- | --- |
| Gluten-free pizza | `bakery` | + `dietary:gluten-free` |
| Low-FODMAP elimination guide | `health` | — (content IS the subject) |
| Decaf brew note | `coffee` | — (no dietary tag needed) |

The rule is executable, not prose: `src/lib/admin/health-scope.ts`
(`holdsOnlyClinicalHealthContent` predicate over any corpus,
`sanitizeHealthWording` rejects general-cooking phrasing on the health
hero, `attachDietaryTag`/`detachDietaryTag` preserve `verticalId` by
identity and prune unknown slugs G10-style) — pinned by
`health-scope.test.ts`, including a drift guard that the seed file's
health literal matches the canonical wording.

**HealthBuilder contract (R2b-4 — SHIPPED, see `editor/health-builder.tsx`
above):** it OWNS clinical protocol steps, dietary-compliance checks
(`dietaryConflicts` — the gluten-free-pizza table row above is this
function's input), allergen warnings (EU-14, server-classified) and macro
calculations (registry per-100g data → per-serving). It NEVER renders
`bakers %`, hydration, fermentation, the flour lock, or brew/serve params
— the forbidden-token list is pinned absent in the render contract, so
any of those appearing under health fails CI, not production.

## 13. Naming glossary — nutrition & servings

Three "nutrition" nouns exist on purpose; they are different layers, and
the names must not be used interchangeably:

| name | layer | lives in | role |
| --- | --- | --- | --- |
| **NutritionRow** | editor-authored repeater | `recipes/[id]/edit/edit-shared.tsx` (the NUTRITION.SYS section) → `nutritionJson` | free-form labels the editor writes (kcal/protein/… rows with amount+unit, PHASE 1.2); displayed on public pages AS AUTHORED, never computed from |
| **NutritionPer100** | registry per-100 g facts | `Ingredient.caloriesPer100g/proteinPer100g/carbsPer100g/fatPer100g/fiberPer100g` (+ `nutritionSource`/`nutritionUpdatedAt`; §11 ONT3b) | the ingredient's raw data; edited via the registry dialog's per-100 g panel; the INPUT for all computed nutrition |
| **RecipeNutrition** | COMPUTED totals | `src/lib/recipe-nutrition.ts` (UI5) + `components/recipe/recipe-nutrition.tsx` | the numbers derived from formula rows × NutritionPer100 per §5 mode semantics — what recipe cards and detail pages DISPLAY |

Related aliases in the same family (do not conflate):
- `Per100`/per-100 g panel — the UI2/ONT3b shorthand for the
  **NutritionPer100** layer on `Ingredient`; nothing else may claim the name.
- `NutritionFormulaRow` (recipe-nutrition.ts) — the pure function's input
  row shape (ingredientId/amount/unit), NOT the editor's NutritionRow.
- `useNutritionCalculator` (the editor's live client hook) computes a
  DRAFT summary from formula state before any save; it must agree with
  `recipe-nutrition.ts` semantics but owns no persistence.

### Servings terminology

| term | meaning | rule |
| --- | --- | --- |
| **servings** | the number of portions a RECIPE yields (the family field; default 4, min 1) | edited in META.SYS; feeds the kitchen `PER SERVING` chip, the ÷-servings chip on standard-mode rows, and the nutrition divide |
| **perServing** | computed nutrition PER PORTION = computed total ÷ servings | NULL when servings ≤ 0 (G1: unknown ≠ 1, never a 0-lie); `RecipeCalorieSummary.perServingKcal*`, `perServingMacros` (health), `perServingChip` (cooking) |
| **targetPieces / targetWeightPerPieceG** | the VARIATION's yield contract (pieces × grams/piece) | the bakers-mode dough mass source (`RecipeCalorieSummary.totalG`) and the ratio world's grams-per-part default — distinct from recipe-level servings |
| **Σ / per-piece** | baker's-mode live summary (bread math) | total dough grams ÷ pieces — the builder's own yield view, per variation, not per recipe serving |

The divide rule is single-sourced: every per-serving number is
`total ÷ servings` (or the mode-equivalent via `computeBreadTotals`
per-piece math); a component that needs a per-serving figure computes it
inside a `lib/*.ts` pure helper, never inline in JSX.

---

## 14. Phase 5 — Scaling, Observability, Ops Readiness & Mobile `/api/v1` Parity

Phase 5 hardens multi-instance runtime behavior, health readiness, automated
retention ops, deployment preflight checks, and mobile API parity without
adding third-party runtime dependencies:

- **Distributed L1/L2 Redis cache epoch sync** (`src/lib/redis.ts`,
  `src/lib/memory-cache.ts`, `src/lib/site-content.ts`):
  - `getCachedRedisCatalogVersion(ttlMs = 5000)` caches the shared Redis
    catalog epoch string locally for 5s so hot read paths avoid per-request
    Redis round-trips; `bumpRedisCatalogVersion()` advances the local epoch
    immediately when `revalidateContent()` runs.
  - `syncMemoryCacheExternalEpoch(externalVersion)` compares the Redis epoch
    against the process-local store's `lastExternalVersion` and automatically
    calls `bumpMemoryCacheVersion()` on drift, evicting stale L1 entries on
    peer instances within ≤5s.
  - `site-content.ts` wraps `getCachedSnapshot` with
    `withCatalogRedisCache(\`full:\${access}\`, 60, ...)` (so all 5 cached
    loaders share Redis L2) and gates L1 loaders through
    `withSyncedMemoryCache(...)`.
- **DB pool resilience** (`src/lib/db-pool.ts`):
  - `pooledDatabaseUrl()` bounds `connection_limit` (default `12`,
    overridable via `BYTE_DB_CONNECTION_LIMIT` or explicit URL param) and
    applies resilient Postgres/Neon defaults `connect_timeout=15` (cold-start
    tolerance against `P1001`) and `pool_timeout=20` (burst concurrency
    buffer) while never overriding explicit query parameters already present
    in `DATABASE_URL` and never leaking credentials on malformed URLs.
- **Enhanced `/api/health` DB + Redis readiness probe**
  (`src/app/api/health/route.ts`, `src/lib/redis.ts`):
  - Executes `db.$queryRaw\`SELECT 1\`` and `redisPing()` (`"ok" | "degraded"
    | "unconfigured"`) in parallel with `Cache-Control: no-store, max-age=0`.
  - Returns `200 { status: "ok", checks: { db: "ok", redis } }` when DB is
    reachable, or `503 { status: "unavailable", checks: { db: "unavailable",
    redis } }` when DB fails, never exposing hostnames, secrets, or raw
    errors. `/api/health/live` remains the dependency-free liveness probe.
- **Internal subscription expiry reminder cron**
  (`POST /api/internal/memberships/expiry-reminders`):
  - Protected by a constant-time SHA-256/`timingSafeEqual` Bearer token guard
    (`BYTE_MEMBERSHIP_REMINDER_SECRET`, falling back to `BYTE_CRON_SECRET`;
    fails closed `503` when unset, `401` when unauthorized).
  - Delegates to `sendExpiringSubscriptionReminders` in
    `src/lib/sms/transactional.ts`: scans active memberships expiring within
    the next 3 days (optional `daysBefore`), respects `smsOptOut` and
    verified SMS identity, deduplicates via `Setting` marker so daily runs
    never double-notify, and supports `?dryRun=1` / `{ dryRun: true }`
    returning `{ ok: true, scanned, sent, skipped, eligible, failed, dryRun }`
    with `Cache-Control: no-store`.
- **Expanded `/api/v1` mobile surface** (`src/app/api/v1/**`):
  - Every route runs `force-dynamic`, sets `X-API-Version: v1`, and returns
    the versioned `{ ok, apiVersion: "v1", data | error }` envelope via
    `v1Ok` / `v1Error` / `wrapLegacyResponseAsV1`.
  - Enriched existing endpoints: `GET /api/v1/me` adds `user.smsOptOut` and
    `counts.cookLogs`; `GET /api/v1/recipes/[slug]` adds anonymous-safe
    `social: { cookCount, rating: { average, count } }`; `GET
    /api/v1/shop/products/[slug]` includes active `variants`.
  - Added versioned wrappers for Phase 3/4 capabilities:
    `/api/v1/recipes/[slug]/ratings` (`GET`/`POST`), `/api/v1/comments`
    (`GET`/`POST`), `/api/v1/me/cook-log` (`GET`/`POST`/`PATCH`),
    `/api/v1/me/sms-preferences` (`GET`/`PATCH`), `/api/v1/follows`
    (`GET`/`POST`/`DELETE`), and `/api/v1/coupons/validate` (`POST`).
- **Deployment readiness preflight & production runbook**:
  - `scripts/deployment-readiness.mjs` (zero dependencies; pure
    `evaluateDeploymentReadiness({ env, rootDir })` + CLI with `--strict` and
    `--json`) checks required/recommended env keys from `process.env` only
    (never reads `.env*` from disk and never prints secret values) plus
    workspace artifacts (`prisma/migrations/`, `.next-release/`, critical
    route files).
  - [docs/DEPLOYMENT_CHECKLIST.md](docs/DEPLOYMENT_CHECKLIST.md) documents the
    bilingual (FA/EN) pre-deploy gates, Neon migration & pooler checklist,
    env var inventory (names only), external services, probes, and cron
    schedules.


