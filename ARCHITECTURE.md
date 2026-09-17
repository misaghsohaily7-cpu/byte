# BYTE — ARCHITECTURE

The working map of the codebase: what exists, where truth lives, and which
conventions are load-bearing. Written at MEGA-PHASE P4; sections marked with
phase tags reference the delivery history in the worklog.

Stack: **Next.js 16 (App Router, Turbopack) · Prisma + PostgreSQL · Tailwind
v4 · zod · next-auth v4 (credentials + optional Google) · vitest**. No Redis,
no queue, no Sentry (yet) — everything runs against one local Postgres.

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

- next-auth v4, **JWT strategy** (30-day), credentials provider only
  (Google gated by `NEXT_PUBLIC_GOOGLE_ENABLED`). Login normalizes
  `email.trim().toLowerCase()`; `authorize()` refuses accounts without a
  hash or with `isActive === false`.
- **Guards** (`src/lib/me-guard.ts`, `src/lib/admin-guard.ts`):
  - `requireLiveMe()` — every `/api/me*` route: session → LIVE DB user →
    must exist and be active. The JWT is only a pointer; the DB is the gate.
  - `requirePanel()` / `requireAdmin()` — `/api/admin*`: live role from DB
    (`admin|editor|staff` ∈ PANEL_ROLES; `staff` ≡ editor) plus
    `sessionVersionMatches(session.sver, live)`.
  - Pages: the `(panel)` layout admits panel roles; ADMIN-only pages
    (users, partners, members, profile edit) run their own `isAdminRole`
    check and render the shared `<AdminForbidden>` retro 403 card — the API
    layer is the real boundary, the page card is UX. Editors additionally
    get a TRIMMED nav (Content / Approvals / Registry only —
    `admin-chrome.tsx`).
- **sessionVersion** bump (password change, role change, admin deactivate)
  silently invalidates every stale token: guards compare and bounce to
  login (`?expired=1`). Client refreshes its own copy via `update()`.
- **Rate limits** (`src/lib/rate-limit.ts`, in-memory sliding window):
  register 5/10min·IP · forgot 3/h·email · reset 15min·IP 10 ·
  change-pw 5/15min · comment 5/h · partner-apply 5/15min · uploads
  20–40/10min · payments 10/h. Process-local — see §9/§10 for the
  multi-instance trigger to move it to Redis.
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

- **Read path**: the (site) layout builds one DB snapshot per render →
  `ContentProvider` (client) serves the same sync getters the old JSON
  consts did (`@/data` server ↔ `@/data/client`, identical contracts).
- **Write path**: every publish/approval change calls
  `revalidateContent()` (`src/lib/revalidate-content.ts`) — a deterministic
  FULL sweep (home, listings, all dynamic detail routes via
  `revalidatePath(path, "page")`, writers/partners/tag pages, sitemap).
- **Caching**: public routes export `revalidate = 60` (ISR);
  account surfaces are `force-dynamic`. `/api/admin/revalidate` re-exposes
  the sweep for staff sessions + `REVALIDATE_SECRET` script calls.
- **Redis trigger criteria** (not needed today): the moment the app runs
  >1 node or ISR must share caches, `rate-limit.ts` and the sweep semantics
  need a shared store (Upstash/Redis `revalidateTag`), not a code rewrite —
  both are single-module seams by design.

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

- **Shell**: `admin-chrome.tsx` — mono window-chrome nav (16 sections),
  role-filtered deck (§2), pending-count badges, cream/ink/mustard retro
  tokens (`border-2 border-ink`, `shadow-hard`, mono uppercase labels,
  pixel hints). Admin views are LTR (`dir="ltr"`) by convention — they are
  staff tooling, not the public bilingual product.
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

## 8. Quality gates

`node .\node_modules\typescript\bin\tsc --noEmit` → **must exit 0** (bare
`npx tsc` resolves the WRONG compiler in this repo — never use it).

- `npx eslint src` → 0 errors (React Compiler lint is on: no setState in
  effects, memo-preservation rules — respect them instead of disabling).
- `npx next build` → 0 errors; build also regenerates route validator types
  (run it after route renames before trusting tsc).
- `npx vitest run` → all green; pure logic ONLY (math, schemas, guards'
  helpers) — components are verified live, not with DOM tests.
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

## 9. Ops notes (Windows-local reality)

- PostgreSQL runs as the local service; `DATABASE_URL`/`DIRECT_URL` point at
  it (pooled + direct). Migrations: `npx prisma migrate dev` — ONLY when a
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

**Shipped**: content DB switch (R3-M) · publish-state + ISR engine (R4a) ·
editors + SEO + media (R4b) · accounts/guards (R5a) · BYTE CLUB plans +
mock payments (R5b) · C-series UX (profiles, comments moderation,
favorites, sessions) · T-series tools + A.1 · H1–H3 · UX1 shared results
pipeline · UX2 family/variant everywhere · PHASE 3A partners (apply,
approve, submit, publish-gate) · S1 dough-source resolver · **MEGA P1 cart
+ guest persistence · P2 role panels + favorites DB + test accounts · P3
calculator registry + engine**.

**Next**:

- **3B — ORDERS**: the cart's disabled CHECKOUT and the partner dash's
  SALES card are the two honest stubs; the order/checkout line items,
  inventory (`inStock`) flows and partner revenue split land together.
- **Comments/ratings round 2**: per-variation ratings, rich comment
  threading; the `Comment.status` half already exists.
- **COOK MODE**: step-by-step full-screen method runner off the bilingual
  `StepBlock` pipeline (pro-tip gating fields already carry the lock marker).
- **Sentry**: deferred until a DSN exists — `src/lib/logger.ts`
  + the request-id proxy (P5, below) were made drop-in compatible so wiring
  the error-report hook is one call. `NEXT_PUBLIC_*` stays free of
  third-party network calls until then.
- **Redis/multi-instance: only when §3's trigger criteria hit.**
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

Backups predate every migration: `npm run db:backup && npm run db:verify`
per [docs/BACKUP.md](docs/BACKUP.md) cadence (the `ont1_master_ingredient`
migration ran against a verified custom-format dump). `npm run db:restore`
proves a dump restores into a scratch DB with a full-table row-count diff.

### Registry seed (REG1a / REG1b)

`prisma/seed-registry-p1.mjs` loads the owner-provided registry parts —
`prisma/data/registry-p1.json` (53) and `registry-p2.json` (57), both through
**one code path and one rule set** (`node prisma/seed-registry-p1.mjs
[path/to/part.json]`), taking the registry 10 → 63 → **120** ingredients.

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
* **Known gap (flagged, not papered over)** — bakery's vocabulary has no
  `OTHER` by design (R2b-1: a bakery row must classify into a real dough
  role) while the `BAKERY_GROUPS` palette does offer `OTHER`. Four REG1b rows
  (potato, barley, oats, corn) therefore declare `bakery=OTHER` and get
  pruned — they stay in the bakery world and still render `OTHER` through the
  group type-fallback, so the intent survives. The pairs are pinned as
  `pruneExceptions` in the test: a NEW violation fails the build. Resolving
  the palette/vocabulary split is an owner decision, not a seed decision.

The pure rules (`fixDensity`, `pruneGroups`, `selectTags`, `nutritionOf`) are
**exported and imported by the test** — one implementation, so the suite can
never agree with a buggy copy.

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
* **Known limit:** the legacy standalone per-variation form
  (`recipes/[id]/[variation]/edit`) lists registry ingredients unfiltered —
  it has no vertical context; the unified editor's BUILDER tab is the
  picker of record.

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
  and `perServingMacros`. HONEST EMPTY STATE is today's live truth: the
  nutrition columns are 0/10 curated until ONT3, so every row renders
  `—`, Σ reads `—` (never a 0-lie) and the summary discloses
  `nutrition pending · ONT3`.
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

