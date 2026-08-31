# PROJECT SNAPSHOT — BYTE (byte.food)
**Generated:** 2026-02-14 · **Purpose:** first external senior review · **Code state:** untouched (read-only audit)
**Split into 3 files:** `_1` = Parts 1–3 · `_2` = Part 4 · `_3` = Parts 5–7

---

═══ PART 1 — PROJECT META ═══

### ⚠️ READ FIRST — stack reality vs. the audit template
The audit template assumed Vite + Firebase. **That is not what this project is.** The real stack is:

| Template assumption | Actual implementation |
|---|---|
| Vite + React SPA | **Next.js 16.1.1 App Router**, but the app is a **single-route client SPA**: one server route `/` (src/app/page.tsx) mounting a `react-router-dom` **HashRouter** (v7.18.3) → real URLs look like `byte.food/#/recipes/...` |
| Firebase Auth + Firestore + rules | **No Firebase at all.** Auth = **NextAuth v4.24.11** (credentials + bcrypt). Data = **two layers**: (1) static typed JSON "collections" in `src/data/*.json` behind a single repository module, (2) **Prisma 6.11 + SQLite** (`db/custom.db`) for user accounts, favorites, saved formulas, comments (schema only) |
| `firestore.rules` | **Does not exist.** Security = server-side `getServerSession` guards inside API route handlers (see Part 5) |
| react-router (routes file) | Confirmed present and load-bearing: `src/byte-app.tsx` (all routes inside the hash router) |

### Stack + versions (from package.json)
- **next** `^16.1.1` (App Router) · **react / react-dom** `^19.0.0`
- **typescript** `^5` · **tailwindcss** `^4` (+ `tw-animate-css`, `tailwindcss-animate`) · shadcn/ui (New York) on Radix primitives
- **react-router-dom** `^7.18.3` (HashRouter — in active use)
- **next-auth** `^4.24.11` (JWT sessions, 30d) · **bcryptjs** `^3.0.3` · **zod** `^4.0.2`
- **prisma / @prisma/client** `^6.11.1` (SQLite datasource)
- **State:** zustand `^5` (installed), @tanstack/react-query `^5.82` (installed, **not used** — app uses `useSyncExternalStore` stores instead)
- Content/i18n: **bilingual by convention** (`xxx_fa`/`xxx_en` field pairs + custom `LanguageContext`) — next-intl `^4.3.4` installed but **not used**
- Fonts: `@fontsource/estedad` (FA display) + next/font (Space Grotesk, IBM Plex Mono, Vazirmatn, Press Start 2P)
- Editor libs installed but **unused**: `@mdxeditor/editor`, `react-markdown`, `recharts`, `@dnd-kit/*`, `@tanstack/react-table`, `embla-carousel-react`
- `z-ai-web-dev-sdk ^0.0.18` (sandbox AI SDK — not used by app features)

### Scripts (package.json)
```
dev        next dev -p 3000 (tee dev.log)
build      next build + copy static/standalone   ← NOTE: build is FORBIDDEN in this sandbox (documented constraint); not run for this audit
start      NODE_ENV=production bun .next/standalone/server.js
lint       eslint .
db:push    prisma db push --accept-data-loss
db:generate / db:migrate / db:reset
```

### ENV STATUS
- `.env` **exists** and contains **exactly ONE key**:
  - `DATABASE_URL=file:***MASKED***` (local SQLite file `db/custom.db`)
- **NextAuth vars are MISSING**: `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `ADMIN_EMAILS`, `NEXT_PUBLIC_GOOGLE_ENABLED` — the worklog (Task 19) records them as having been appended, but they are **not in the file today**. Consequence, verified in dev.log: NextAuth is running on its **dev fallback secret** (`next-auth.js.org/warnings#no_secret` warning fires). Sessions work in dev; this is a **real production blocker / session-stability risk**.
- No Firebase vars (no Firebase). No Google OAuth creds (provider correctly self-disables when absent).
- **DEMO MODE?** Precisely: **content is "seed JSON" mode** (all recipes/articles/products/tags are static JSON, compiled into the bundle); **accounts are real DB mode** (Prisma/SQLite). DB today contains **1 user** — `misaghsohaily7@gmail.com` (role `staff`, the first-user bootstrap), 0 favorites, 0 formulas, 0 comments.
- No secrets other than the SQLite path exist to mask; `NEXTAUTH_SECRET` is absent (that itself is the finding).

### Does it compile?
- `bun run lint` → **PASS (exit 0)**
- `bunx tsc --noEmit` → **PASS for the app graph (src/ = zero errors)**; 4 errors total, **all pre-existing scaffold noise outside the app**, in template folders that ship with the sandbox:
  - `examples/websocket/frontend.tsx` — missing `socket.io-client` types
  - `examples/websocket/server.ts` — missing `socket.io` types
  - `skills/image-edit/scripts/image-edit.ts` — SDK type mismatch
  - `skills/stock-analysis-skill/src/analyzer.ts` — SDK type mismatch
- `next build` **not run** — forbidden in this sandbox environment (stated constraint of the dev environment; only dev server on port 3000 is allowed). Dev server currently runs healthy: `GET / 200`, `GET /api/auth/session 200` in recent dev.log, no runtime errors.

### `git log --oneline -20`
Repo exists; 20 commits, messages are opaque session UUIDs (no human-readable history):
```
81f8815 f310eb4d-f88f-4e7b-b1ea-77cab594f20a
b1eb8c1 1e08ba44-e75d-4e0d-9f3f-35e2b422d4e1
b8713df bb87041b-6bd1-4f7b-af08-080e30333b13
0636e0b 123760ef-6fa6-415e-8589-e483da109c7b
9d4a5f4 48e9908b-5b09-4d77-bf3a-c1a0ac5e24e9
eab2625 04b6fa41-4406-4bfc-a90c-158e3d310916
b183b99 743c482b-a39b-4adf-bffd-57788e4b79f7
125e261 7e61b132-5bb5-4dfe-823d-1ef8bc5a7beb
6084962 f1839b97-7a1e-4b80-8a12-0f45944759a1
44e1ec0 771df8c8-a395-4a13-ad5e-569d2d9d1c24
fe19438 4c0ddce8-2d97-4819-84be-0e6c9161d4bf
28e7cc5 c1c965d7-7371-40e0-8d78-cb6b9f0305d4
ed828dc 25b507c2-7824-4588-93b4-087fe96c1d75
2c0ec93 a80cf3ff-7f97-4b67-ab2e-33006c155c94
ad57e83 3081c362-f71f-4635-8f17-2439056a5686
cacaf77 691fe569-00cf-426c-8a2b-12708ab0d0d4
acb5b41 c52e2bb6-4975-432e-b6de-a28b5cb9e583
2d44b59 4759152b-1879-4051-ba0c-aac83ba4055d
a0b0d98 b4ccd47b-13c0-4b3c-824a-b8f32ca4e4b7
af4a3ea 7862868d-8434-4f8d-8182-9b85edaec715
```

---

═══ PART 2 — FEATURE STATUS MATRIX ═══

Legend: **working** = shipped + browser-verified · **partial** = real but incomplete · **placeholder** = exists in name/UI shape only · **missing** = not in codebase. Statuses are cross-checked against the engineering worklog (`worklog.md`, Tasks 1–20) — that file is the authoritative build history.

| # | Feature | Status | Notes |
|---|---|---|---|
| 1 | Public site pages | **working** | 17 routes: home, /recipes, /recipes/:slug, /recipes/:slug/:variation, /log, /log/:slug, /tags/:slug, /tools, /tools/dough, /shop, /search, /favorites, /about, /contact, /login, /register, /me + 404 catch-all. All browser-verified (FA+EN, mobile 390px). |
| 2 | Bilingual FA/EN + RTL | **working** | Custom `LanguageContext` (FA default, RTL↔LTR mirror on `<html>`), every content field is `_fa`/`_en` pair, `pickField()` fa→en fallback, localStorage persist, per-language font stacks. Persian text search normalization (ي→ی، ك→ک، ZWNJ, Persian/Arabic digits). |
| 3 | Recipes + variations | **working** | 3 families / 6 variations / real editorial content, baker's-% formula engine, fermentation specs, sources. **BUT**: static JSON only — no CMS, no `published` flag on recipes/articles (only products have one). |
| 4 | Structured steps + check-off | **working** | `StepBlock {text_fa, text_en, timer_min?, is_pro_tip?, image?}` — 39 blocks / 12 timers / 3 PRO tips. Per-variation tick persistence (localStorage), pixel-checkbox checklist rows, progress meter, reset. |
| 5 | **Bread builder (E4)** | **missing** | E4 (structured template-form builder + dynamic steps wizard + auto-publish) was requested by the owner but **never implemented — zero code exists**. Closest shipped thing is the public DOUGH.CALC calculator (read-only reuse of seed formulas). |
| 6 | Preferment / liquid-factors logic | **missing** | No preferment pooling, no liquid-contribution/hydration-adjustment math anywhere. Formula math is plain baker's-% (flour=100). |
| 7 | Calculator + database sync | **partial** | DOUGH.CALC works (3 anchor modes, live grams, shareable `?v=` deep link, receipt, print). Sync: signed-in formulas sync to `SavedFormula` table (union-merge, newest-ts-wins, cap 24) — **verified working**; but calculator cannot *create* recipes, only rescale existing seed formulas. |
| 8 | Shop catalog | **partial** | /shop renders 4 display-only product cards with `published` filter, vertical chips, Collection JSON-LD. **No checkout/cart/prices-as-numbers** (localized price strings; display only by design). |
| 9 | Tags | **working** | 17-tag registry, aggregated /tags/:slug pages (recipes/notes/pantry), tag chips on cards, /log ?tag= filter, tag names included in search. Tags live in JSON; the admin CRUD for them doesn't exist (see #16). |
| 10 | Favorites | **working** | Typed v2 store `{recipes, products, articles}` + legacy v1 auto-migration, localStorage + server mirror sync (union-only) for signed-in users, export/import JSON round-trip, multi-tab live sync, header count badge. |
| 11 | User accounts + profiles | **working** | Register (zod + bcrypt), NextAuth credentials login, JWT session w/ id+role, header account menu, protected /me with profile rename (PATCH → session refresh), member-since, staff chip. |
| 12 | Comments + moderation | **missing** (schema-only) | `Comment` Prisma model exists (status published/hidden, indexes) but **zero API routes, zero UI, zero moderation** — CHANGE 5 steps 3–4 were planned and gated, never built. /me "Comments" tab shows an honest SOON chip. |
| 13 | Roles (admin/editor/member) | **partial** | Only `"user" | "staff"` exist (schema + JWT). First registered user OR `ADMIN_EMAILS` allow-list → staff. **No admin/editor distinction, no role-guarded routes, no role UI beyond a chip.** |
| 14 | Premium gating | **missing** | PRO step tips render a chip with **no gate** — data model carries `is_pro_tip` flag; the gating CHANGE (7) was never built. No premium tier/subscription concept anywhere. |
| 15 | Analytics/insights | **missing** | Nothing. No view counters, no dashboards. (A `getDataStats()` content counter exists for home/about decor — not analytics.) |
| 16 | Admin panel | **missing** | **No /admin routes exist at all.** CHANGE 1 steps 2–4 (admin login gate, tag CRUD, editors) were planned and gated — never built. The only "staff" artifacts are the role + chip + the plan. |
| 17 | SEO panel | **missing** | No admin SEO surface. What exists is automatic: per-page title/meta hook, site-wide OG card (next/og), WebSite JSON-LD, metadata in layout. |
| 18 | Media library | **missing** | 6 generated placeholder bread SVGs in /public/img; `StepBlock.image?` field is reserved but unused. No upload UI, no storage, no library. |
| 19 | JSON import | **partial** | Exists **only for favorites** (BYTE export shape + v1 flat array + bare array, union-merge, corrupt-file toast). **No content JSON import** (no admin, no importer for recipes/articles). |
| 20 | Auto-publish pipeline | **missing** | No pipeline. Only status primitives: `Product.published` boolean filtered in repository getters, `Comment.status` default "published" (unused). No draft→review→publish flow, no rebuild step, nothing. |
| 21 | Sitemap | **missing** | No sitemap route/file. `robots.txt` allows all bots. Structural caveat: HashRouter URLs (`/#/...`) make classic sitemaps/crawling weak — SEO is inherently limited by the SPA choice. |
| 22 | JSON-LD | **working** | WebSite (layout) + Recipe w/ HowToSteps (variation) + Article + CollectionPage/ItemList (tags, shop) — all client-injected with cleanup, verified in browser. |
| 23 | Tools hub (BYTE LAB) | **partial** | /tools hub live; DOUGH.CALC real; RATIO.LAB / LAMINATION.CALC / DILUTION.SYS are visible cards with SOON chips, non-functional. |
| 24 | Print system | **working** | Toner-safe print stylesheet, print-only masthead w/ canonical URL + batch marker, hash-link href printing (broken selector was found & fixed). |
| 25 | Search | **working** | URL-as-state (?q=), grouped results (recipes/variations/articles), Persian-normalized, recent searches, "/" shortcut. Client-side over seed JSON only — fine at this scale, won't scale to DB content. |
| 26 | Newsletter / contact forms | **placeholder** | Honest demo forms: client validation, fake-async success toasts, **data never leaves the browser** (labeled as demo). mailto: link is real. |

**Bottom line:** a polished, verified *public read-only content product* + real accounts/favorites/formulas sync. Everything administrative (E4 builder, admin panel, comments, moderation, publish pipeline, roles beyond staff, premium, analytics, media, sitemap) is **not built** — several exist only as gated plans in the worklog.

---

═══ PART 3 — FILE TREE ═══
(excluding node_modules, .next, .git, and the sandbox's vendored `skills/` tree — 238 dirs of bundled AI skill templates that are **not part of the app**; `examples/` is likewise scaffold. Flagging them because they pollute tsc and shouldn't confuse the review.)

```
.
├── db/
│   └── custom.db                      # SQLite (Prisma) — 1 user, 0 favorites/formulas/comments
├── download/                          # QA screenshots (agent-browser artifacts)
│   └── *.png (33 step screenshots)
├── examples/
│   └── websocket/                     # scaffold demo (NOT app code; tsc noise)
│       ├── frontend.tsx
│       └── server.ts
├── mini-services/                     # empty
├── prisma/
│   └── schema.prisma                  # User / Favorite / SavedFormula / Comment
├── public/
│   ├── img/                           # 6 generated placeholder bread SVGs
│   ├── logo.svg
│   └── robots.txt
├── scripts/
│   └── gen-placeholders.ts            # bun script that generated the SVGs
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   │   ├── [...nextauth]/route.ts   # NextAuth v4 handler
│   │   │   │   └── register/route.ts        # POST register (zod+bcrypt, staff bootstrap)
│   │   │   ├── me/
│   │   │   │   ├── favorites/route.ts       # GET/POST toggle|remove|clear|merge
│   │   │   │   ├── formulas/route.ts        # GET/POST merge/DELETE ?key=
│   │   │   │   └── route.ts                 # GET profile+counts / PATCH rename
│   │   │   └── route.ts                     # scaffold "Hello, world!" leftover
│   │   ├── globals.css                # design tokens, hard shadows, key physics, print CSS
│   │   ├── icon.svg                   # CRUMB favicon (generated)
│   │   ├── layout.tsx                 # fonts, metadata, WebSite JSON-LD, Toaster
│   │   ├── manifest.ts                # PWA manifest (metadata-only, no SW)
│   │   ├── opengraph-image.tsx        # next/og 1200×630 share card
│   │   └── page.tsx                   # THE server route — mounts the client SPA
│   ├── components/
│   │   ├── layout/                    # header, footer, mobile-drawer, marquee,
│   │   │                              # breadcrumbs, back-to-top
│   │   ├── pixel/pixel-crumb.tsx      # CRUMB mascot (12×12 pixel-map SVG)
│   │   ├── retro/                     # article-card, filter-chip, image-frame,
│   │   │                              # product-card, reading-progress, recipe-card,
│   │   │                              # retro-button, spec-badge, step-checklist-row, tag-chip
│   │   ├── system/account-sync.tsx    # invisible sign-in sync for formulas
│   │   └── ui/                        # 50 shadcn/ui components (vendored)
│   ├── context/
│   │   ├── favorites-context.tsx      # typed v2 store + server sync + legacy migration
│   │   └── language-context.tsx       # FA default, RTL/LTR, localStorage
│   ├── data/
│   │   ├── articles.json              # 3 articles
│   │   ├── ingredients.json           # 10 ingredients
│   │   ├── index.ts                   # THE repository layer (+ formula math + search)
│   │   ├── products.json              # 4 products
│   │   ├── recipes.json               # 3 families / 6 variations / 39 step blocks
│   │   ├── tags.json                  # 17 tags
│   │   ├── types.ts                   # content model (bilingual contract)
│   │   ├── ui.json                    # bilingual UI strings (~814 lines)
│   │   └── verticals.json             # 4 worlds
│   ├── hooks/
│   │   ├── use-mobile.ts
│   │   ├── use-my-formulas.ts         # MY_FORMULAS.DAT store + sync
│   │   ├── use-page-meta.ts           # per-page title/description
│   │   ├── use-recent-searches.ts
│   │   ├── use-step-progress.ts       # per-variation step ticks
│   │   └── use-toast.ts
│   ├── lib/
│   │   ├── auth.ts                    # NextAuth options (credentials+conditional Google)
│   │   ├── db.ts                      # Prisma client singleton
│   │   ├── utils.ts                   # cn()
│   │   └── vertical-colors.ts         # token→utility map
│   ├── screens/                       # 18 screens (the actual pages)
│   │   ├── about-screen.tsx
│   │   ├── article-screen.tsx
│   │   ├── auth-screen.tsx
│   │   ├── construction-screen.tsx    # 404 / CRUMB
│   │   ├── contact-screen.tsx
│   │   ├── dough-calculator-screen.tsx  # 743 lines — DOUGH.CALC
│   │   ├── favorites-screen.tsx
│   │   ├── foundation-screen.tsx      # dev harness (kept from step 1)
│   │   ├── home-screen.tsx
│   │   ├── log-screen.tsx
│   │   ├── me-screen.tsx
│   │   ├── recipe-family-screen.tsx
│   │   ├── recipes-screen.tsx
│   │   ├── search-screen.tsx
│   │   ├── shop-screen.tsx
│   │   ├── tags-screen.tsx
│   │   ├── tools-screen.tsx
│   │   └── variation-screen.tsx
│   ├── types/
│   │   └── next-auth.d.ts             # session augmentation (id, role)
│   ├── byte-app.tsx                   # HashRouter + shell + shortcuts  ← the "router file"
│   └── byte-client.tsx                # dynamic(ssr:false) wrapper
├── tests/                             # 3 sandbox runtime shell scripts (scaffold)
├── tool-results/                      # agent tooling artifacts
├── upload/                            # empty (sandbox uploads)
├── Caddyfile                          # sandbox gateway config
├── bun.lock
├── components.json                    # shadcn config
├── dev.log / server.log               # runtime logs (dev only)
├── eslint.config.mjs
├── next-env.d.ts
├── next.config.ts
├── package.json
├── postcss.config.mjs
├── tailwind.config.ts
├── tsconfig.json
├── worklog.md                         # ← authoritative engineering history (Tasks 1–20)
├── .env                               # ONE key: DATABASE_URL  ⚠️ NextAuth vars missing
└── PROJECT_SNAPSHOT_1/2/3.md          # this audit
```
