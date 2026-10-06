# Design Audit Report — Phase 1

**Site:** BYTE (`C:\Projects\byte`) · Next.js 16 App Router + Tailwind v4
**Captured:** 2026-10-06 · **Method:** `scripts/design-audit-screenshots.mjs` (system Chrome 154 via `puppeteer-core`, full-page) + `scripts/design-audit-inventory.mjs` (static scan).
**Baseline:** production build served at `http://localhost:3000`; authenticated via seed accounts `editor1@test.byte` / `influencer1@test.byte` (`ByteTest123!`).

---

## 1. Screenshots

All 24 captures succeeded (HTTP 200), full-page, in `design-audit/screenshots/`
(manifest: `design-audit/capture-manifest.json`).

| Page | Desktop 1920×1080 | Mobile 375×812 |
|---|---|---|
| Home `/` | `home-desktop.png` (120 KB) | `home-mobile.png` (70 KB) |
| Recipes list `/recipes` | `recipes-list-desktop.png` (126 KB) | `recipes-list-mobile.png` (125 KB) |
| Recipe detail `/recipes/napoletana-pizza` | `recipe-detail-desktop.png` (170 KB) | `recipe-detail-mobile.png` (155 KB) |
| Shop `/shop` | `shop-desktop.png` (97 KB) | `shop-mobile.png` (108 KB) |
| Log `/log` | `log-desktop.png` (96 KB) | `log-mobile.png` (95 KB) |
| Club `/club` | `club-desktop.png` (89 KB) | `club-mobile.png` (58 KB) |
| Creator profile `/creators/chef_test` | `creator-profile-desktop.png` (78 KB) | `creator-profile-mobile.png` (62 KB) |
| Admin dashboard `/admin` | `admin-dashboard-desktop.png` (93 KB) | `admin-dashboard-mobile.png` (82 KB) |
| Admin recipes `/admin/recipes` | `admin-recipes-desktop.png` (73 KB) | `admin-recipes-mobile.png` (33 KB) |
| Recipe editor `/admin/recipes/napoletana-pizza/edit` | `admin-editor-desktop.png` (424 KB) | `admin-editor-mobile.png` (450 KB) |
| Creator dashboard `/admin/creator` | `creator-dashboard-desktop.png` (53 KB) | `creator-dashboard-mobile.png` (42 KB) |
| Creator wizard `/admin/creator/recipes/new` | `creator-wizard-desktop.png` (43 KB) | `creator-wizard-mobile.png` (29 KB) |

**Capture notes**
- `networkidle2` never settles on this app (the analytics beacon + fonts keep connections alive) — the script uses `waitUntil: "load"` + a 900 ms settle instead.
- Auth (editor context for `/admin`, influencer context for `/admin/creator`) succeeded — no page landed on `/login`.
- The two **editor** snaps are 5–7× larger than any public page → the editor is visually dense (builder tables, many bordered panels).

---

## 2. Color Palette

### 2.1 Core tokens (`src/app/globals.css` · Tailwind v4 `@theme`)
| Token | Hex | Role |
|---|---|---|
| `--color-cream` | `#f6f0e1` | page background |
| `--color-surface` | `#fffdf6` | cards / panels |
| `--color-surface-dim` | `#ede4cd` | secondary fills |
| `--color-ink` | `#211a12` | text + borders (the signature 2px border) |
| `--color-ink-soft` | `#5c5344` | secondary text |
| `--color-line` | `#d9cdb2` | hairlines |
| `--color-brand` | `#e8432d` | primary red |
| `--color-brand-deep` | `#c2321f` | primary hover/destructive |
| `--color-mustard` | `#f2b72e` | accent / warnings |
| `--color-leaf` | `#2e9c5c` | success |
| `--color-leaf-deep` | `#1e7a45` | success text |
| `--color-crust` | `#7a4a2b` | warm brown |
| `--color-olive` | `#7e7c3f` | muted green |
| `--color-amber` | `#e8b04b` | secondary accent |

Shadows are hard, ink-offset: `--shadow-hard-xs/sm/s3/hard/lg/xl` = 1–8px `#211a12`. Radius base `--radius: 0.125rem` (near-square).

### 2.2 Vertical theme tokens (`[data-vertical="…"]`)
| Token | primary | text | accent | muted |
|---|---|---|---|---|
| `mustard` (default) | `#f2b72e` | `#211a12` | `#f9d371` | `#fdf3d8` |
| `brand` | `#e8432d` | `#fffdf6` | `#ff7a5c` | `#fde4de` |
| `crust` | `#7a4a2b` | `#fffdf6` | `#9a6a44` | `#f3ead9` |
| `leaf` | `#2e9c5c` | `#fffdf6` | `#5cc284` | `#e3f6ec` |
| `olive` | `#7e7c3f` | `#fffdf6` | `#a3a15b` | `#f3f2e2` |
| `cooking` | `#c65d3e` | `#fffdf6` | `#e08a6b` | `#fae9e2` |
| `health` | `#8bc34a` | `#211a12` | `#b5d984` | `#eef7dd` |

Each block overrides `--vertical-primary/-text/-accent/-muted`; a neutral `:root` fallback + a dark-mode override exist. Consumed via `bg-[var(--vertical-primary)]` etc. (Rail F4).

### 2.3 Semantic mapping
- **Success** = `leaf`/`leaf-deep` · **Warning** = `mustard`/`crust` · **Error/destructive** = `brand-deep` · **Info/neutral** = `ink-soft`/`surface-dim`.
- shadcn bridges: `--background/-foreground/-card/-primary/-secondary/-muted/-accent/-destructive/-border/-input/-ring` all alias the tokens above.

### 2.4 Raw hex outside tokens (drift)
27 distinct hex literals appear outside `@theme`; most are legitimate (confetti palette in `src/lib/motion.ts`, `opengraph-image.tsx`). **Notable drift:**
- `bg-[#b06a3b]` + `text-[#7a4a25]` — the **Bronze activity-tier chip** (Rail I8) uses ad-hoc hex instead of a token.
- `#7A4A2B` repeated in `pixel-crumb.tsx`, `motion.ts` (crust, hardcoded).
- `#1a0dab`/`#006621`/`#545454` — a Google-search-preview mock in the SEO editors (fine, but off-palette).

---

## 3. Typography

### 3.1 Fonts (`src/app/layout.tsx`, `next/font/google`)
| Variable | Face | Used for |
|---|---|---|
| `--font-grotesk` | **Space Grotesk** | display + body (`app-font-display` / `app-font-body`) |
| `--font-plex-mono` | **IBM Plex Mono** | the dominant UI voice (`font-mono`, ~2 051 uses) |
| `--font-vazir` | **Vazirmatn** | Persian text |
| `--font-pixel-face` | **Press Start 2P** | `font-pixel` accents (42 uses) |

**Persian support:** yes — Vazirmatn is a dedicated Arabic-script face; the body stack is `var(--font-grotesk), "Estedad", var(--font-vazir), ui-sans-serif, system-ui` (Estedad is also a Persian-capable fallback). Mono uses `var(--font-plex-mono), monospace`.

### 3.2 Font sizes (most → least)
`text-xs` **592** · `text-sm` **367** · `text-2xl` 67 · `text-lg` 61 · `text-xl` 54 · `text-3xl` 50 · `text-4xl` 38 · `text-base` 23 · `text-5xl` 20 · `text-6xl` 4.
→ The UI is overwhelmingly **small type** (xs+sm = **959** of ~1 276). Many admin/public labels are 9–11px via arbitrary `text-[9px]/[10px]/[11px]`.

### 3.3 Font weights
`font-mono` 2 051 · `font-bold` **1 277** · `font-display` 148 · `font-semibold` 42 · `font-pixel` 42 · `font-medium` 24 · `font-normal` 5 · `font-black` 4.
→ **Bold is the default** (every mono label is bold + uppercase + tracking). Only 42 `font-semibold` / 24 `font-medium` → weak intermediate hierarchy between "shouty bold" and body.

---

## 4. Spacing System

Scale is tokenized in `:root` (`--sp-1…--sp-24` = 4/8/12/16/20/24/32/40/56/96) and mirrored by Tailwind's default 4px grid.

**Padding (top):** `px-4` 287 · `px-2` 232 · `px-3` 189 · `p-4` 175 · `py-0.5` 161 · `px-6` 128 · `px-1.5` 120 · `py-2.5` 115 · `py-2` 110 · `py-10` 76.
**Margin (top):** `mx-auto` 142 · `mt-1` 117 · `mt-2` 103 · `mt-3` 90 · `mt-6` 69 · `mt-4` 65 · `mr-1` 58.
**Gap (top):** `gap-2` 323 · `gap-3` 155 · `gap-1` 135 · `gap-1.5` 121 · `gap-4` 94 · `gap-6` 26.

**Consistency read:**
- The scale is respected (4/8/12/16/24 dominate) — good.
- `.5` steps (`py-0.5`, `px-1.5`, `gap-1.5`, `py-2.5`) are used heavily for the micro-chip aesthetic; not a problem, but they're the de-facto second scale.
- **Ad-hoc pixel paddings** (`p-[…]`) exist for the 2px hidden-field offsets; minor.
- Shell widths are tokenized: `--shell-page:1152px`, `--shell-read:880px`, `--shell-wide:960px` — but the admin content cap uses `max-w-6xl` (1152px) directly in several places (fine, matches shell-page).

---

## 5. Component Inventory

101 `.tsx` components under `src/components` (excluding tests). Categories + notable usage:
- **UI primitives** (`components/ui/*`, lowercase files): label 1226 · button 805 · toast 442 · input 423 · select 360 · card 161 · badge 158 · avatar 113 · table 109 · switch 80 · dialog 66 · alert 46 · tabs 37 (matches are word-occurrences, not strict JSX counts).
- **Layout**: sidebar 35 · footer 31 · breadcrumbs 17 · theme-switch 13 · bottom-nav 2 · mobile-drawer 2 · public-shell 3.
- **Domain/retro**: `pixel-crumb` 25 · `retro-button` 21 · `recipe-nutrition` 20 · `recipe-card` 10 · `article-card` 7 · `tag-chip` 7 · `product-card` 6 · `spec-badge` 6 · `filter-chip` 4 · `image-frame` 5 · `add-to-cart` 3.
- **Editor/admin**: `editor-shell` 5 · `media-picker` 8 · `formula-kcal-chip` 7 · `field-affordances` 10 · `ingredient-usage-list` 4 · `step-image-picker` 3 · `save-status-indicator` 3 · `analytics-chart` 3 · `creator-status-badge` 2 · `view-tracker` 2.

**Low-usage / possible dead or one-off (uses ≤ 2):** `creator-status-badge`, `view-tracker`, `bottom-nav`, `mobile-drawer`, `change-password-card`, `byte-wordmark`, plus several shadcn primitives likely unused (`sonner`, `menubar`, `resizable`, `aspect-ratio`, `carousel`, `command`, `context-menu`, `navigation-menu`, `hover-card`, `collapsible`, `radio-group`, `progress`, `skeleton`, `slider`, `scroll-area`, `pagination`, `calendar`, `form`). **Recommend a dead-primitive sweep.**

---

## 6. Responsive Design

**Breakpoint utilities:** `sm:` **341** · `md:` **177** · `lg:` **79** · `xl:` **34** · `2xl:` **0**.
- Mobile-first (min-width) usage dominates, `sm`-heavy → the site is **mobile-first**, tuned from 375px up.
- `2xl` is never used → the max content shell caps at `max-w-6xl` (1152px); on very wide displays the layout is centered with generous margins (acceptable for the brand, but there is no large-screen density boost).
- Admin uses `lg:` for the sidebar (fixed ≥1024px) and a horizontal nav strip below — captured fine at 375px.

---

## 7. Accessibility (quick scan)

| Metric | Value |
|---|---|
| `aria-label` occurrences | **413** (very strong) |
| `<img>` tags | 29 · **without `alt`:** 0 real (the 3 flagged are regex text inside a *test* file) |
| `<button>` | 207 |
| `<a>` (raw) | 27 |
| `<Link>` (next/link) | 152 |
| `<h1>` | 89 (≈ one per page) |

**Read:** interactive controls are labelled (aria-label heavy), images carry `alt` (often `alt=""` for decorative — correct), and touch targets use `min-h-[44px]/[48px]` patterns in the newer surfaces. Main residual risks: very small type (9–11px) as *content*, and the icon-only buttons whose only affordance is a tooltip.

---

## 8. Known Issues (from previous rails)

### Frontend audit (Rails F1–F6)
- Autosave timer instability (fixed F1); builder tables overflowed on mobile (fixed F1 via `overflow-x-auto`).
- Duplicate home "featured" block removed (F5); vertical theming was partial → consolidated F4/F4-FIX.
- Header was glassy/off-token → rebuilt to sharp tokens (F6/F6-FIX).
- Still open: bakery vertical's DB color token is `mustard` (not a crust/brown) — a data decision, not code.

### Editor experience (Rails E1–E9)
- Publish blockers (E1), nav exposure of hidden lists (E2), step-count shrink guard (E3), undo/redo (E4), save-state machine (E6), ingredient impact drill-down (E7), draft preview (E8), Ctrl+S + CSV + step images + calorie sort (E9).
- Known follow-ups: `/admin/articles` and `/admin/products` lists are not in the editor nav (admin-only); the FAMILY island is outside the undo snapshot; `bread-builder` is still a static import (the other 5 builders are dynamically split).

### Influencer platform (Rails I1–I8)
- No `Role` enum (role is a String) — deliberate; handle uniqueness is app-normalized (lowercase).
- Influencer-scoped panel + creator dashboard + wizard + verification + referrals + activity tiers delivered.
- Known follow-ups: activity-tier downgrade grace is 30 days (a single post-grace run applies it); no `publishedAt` column (activity uses `updatedAt`); "priority in search" / "priority support" benefits are surfaced as messaging, not wired features; the referrals 20/day cap is enforced at attach-time.

---

## 9. Initial Observations (from capture + scan)

1. **The aesthetic is deliberate and coherent** — hard 2px ink borders, zero-radius panels, offset shadows, mono/uppercase micro-labels, cream paper. It reads as a "retro-print" system and is applied consistently across public + admin.
2. **Type is very small.** `text-xs` + `text-sm` dominate (959 uses) and many labels are 9–11px; on a 375px mobile screen this is the highest-risk legibility issue. The persistent **bold** weight removes intermediate hierarchy (only 66 medium/semibold total).
3. **Editor density.** The recipe editor screenshots are 424–450 KB (largest by 5×) with many side-by-side bordered panels; on mobile it stacks into a long, dense scroll. Worth a dedicated editor-density pass.
4. **Vertical theming is 95% tokenized** — only the new Bronze tier chip (and a couple of confetti/OG palettes) use raw hex; a small cleanup unifies it.
5. **Mobile-first is real** (`sm` 341 vs `xl` 34; `2xl` unused), but there's no large-screen tier — wide desktops get the same 1152px shell.
6. **Admin mobile nav** collapses to a horizontal chip strip; the screenshots show it fits, but discoverability of deeper sections on 375px is limited.
7. **Accessibility fundamentals are strong** (413 aria-labels, 0 missing `alt`), so the a11y work is about *type size* and *contrast of `ink-soft` on `surface-dim`*, not missing labels.
8. **Screenshot fidelity:** images/fonts rendered in all snaps; no broken-image placeholders observed. Public pages are lightweight HTML (home ≈ 458 KB incl. inline snapshot).

---

## Appendix — regenerate
```
node scripts/design-audit-screenshots.mjs   # → design-audit/screenshots/*.png + capture-manifest.json
node scripts/design-audit-inventory.mjs     # → design-audit/inventory.json
```
Requires the app running on `:3000` and `design-audit/screenshots/` writable. Chrome path overridable via `CHROME_PATH`.
