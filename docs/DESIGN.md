# BYTE — DESIGN LANGUAGE (SOURCE OF TRUTH)

> Version **R1-P4** (supersedes DESIGN.LS v2.0 notes; keeps its numbering).
> This file is the implementation contract for UI components. Brand voice and
> image-generation rules live in [BRAND-IDENTITY.md](./BRAND-IDENTITY.md).
> If code and this document disagree, fix them in the same change. ARCHITECTURE.md §7 points here.

The soul: **a warm, precise digital kitchen** — 2px ink borders, hard offset
shadows (no blur, ever), a consistent family of Lucide line icons, mono
machine labels, and physical keys that **press**. Pixel art is reserved for
the BYTE wordmark/CRUMB brand signature. Bilingual first (FA RTL / EN LTR),
warm cream by day, warm night by switch.

---

## 1. Color

### Identity palette (light = the default skin)

| Token            | Value     | Job                                             |
| ---------------- | --------- | ----------------------------------------------- |
| `--color-cream`  | `#f6f0e1` | page ground                                     |
| `--color-surface`| `#fffdf6` | cards / raised fill                             |
| `--color-surface-dim` | `#ede4cd` | hover / dim fill                           |
| `--color-ink`    | `#211a12` | text · borders · ALL hard shadows               |
| `--color-ink-on-accent` | `#211a12` | fixed text on bright fills in both themes |
| `--color-ink-soft` | `#5c5344` | secondary text                                  |
| `--color-line`   | `#d9cdb2` | dashed rules, dividers                          |
| `--color-brand`  | `#e8432d` | bright red accent, focus ring, wordmark dot     |
| `--color-brand-deep` | `#c2321f` | accessible red key fill / pressed state          |
| `--color-mustard`| `#f2b72e` | highlights, schedule pips, key caps             |
| `--color-leaf`   | `#2e9c5c` | success / vegan / checked                       |
| drinks vertical  | `#2d718f` | dark theme `#74bdd7`; light text on primary      |
| `--color-leaf-deep` | `#1e7a45` | leaf hover                                    |
| `--color-crust`  | `#7a4a2b` | CRUMB art brown                                 |
| `--color-olive`  | `#7e7c3f` | chart series                                    |
| `--color-bread`  | `#fffdf6` | CRUMB art interior (fixed bright, both themes)  |
| `--color-amber` / `--color-amber-dim` | `#e8b04b` / `#8a6a34` | dark-theme switch/night accents |

### Warm night (`[data-theme="dark"]`)

Re-points ONLY the `--color-*` tokens — components never branch on theme.
Key deltas: page `#1a1612`, surface `#241e18`, ink → `#efe6d8` (so borders
**and every hard shadow** invert with it), `--color-leaf: #35b267`
(`#2e9c5c` becomes its deep), `--color-brand-deep: #f06a50`.
`brand` red and `mustard` are UNCHANGED by owner decree.

### CRUMB — the six colors

CRUMB is BYTE's curious toast character: rounded top, browned crust, square
shoulders, flat heel, clear ink eyes, and a small red smile. Its chef form
keeps the toast face under a toque; its theme-switch forms keep the same
silhouette with sleepy/awake eyes.
Sprite art uses only the approved BYTE palette colors, as needed: **ink ·
crust · bread · mustard · leaf · brand** (`src/components/pixel/pixel-crumb.tsx`).
No unapproved color; SVG pixels use `shape-rendering: crispEdges`.
This pixel treatment applies to CRUMB only; action and navigation icons use
the shared Lucide line-icon mapping in `src/components/brand/byte-icon.tsx`.

## 2. Typography (CLOSED LIST — no other faces may be loaded)

| Face            | Role          | Notes                                        |
| --------------- | ------------- | -------------------------------------------- |
| Space Grotesk   | EN display+body | `--app-font-*` order swaps per `html[lang]` |
| Estedad         | FA display+body | local `@fontsource` (400–900)               |
| Vazirmatn       | FA fallback   | webfont                                      |
| IBM Plex Mono   | mono          | ALL machine/data text, always `dir="ltr"` + `tabular-nums` |
| Press Start 2P  | pixel         | **RESTRICTED**: `.SYS` titles / ACTIVE·SOON badges / loading, 8–10px, Latin-only, never body |

Scale `--fs-50 … --fs-900` (50, 100, 150, 200, 300, 400, 500, 600, 700, 800, 900).
Line rules: FA body **1.8** · EN body **1.6** · display **1.25 / −0.01em**.
Reading measure: `.measure-lead` **60ch** (lede) · `.measure-body` **68ch**
(article/recipe columns).

## 3. Spacing

Ladder `--sp-1…--sp-24` (px): **1, 2, 3, 4, 5, 6, 8, 10, 14, 24**.
Never a value between steps (40px floor uses `min-h-[var(--sp-10)]`, etc.).
Page shell caps at `--shell-page`.

## 4. Touch floors

- **48px** — primary keys (`.pressable`, header rail `h-12`).
- **44px** — tap targets (drawer nav rows `min-h-14`, FAQ `summary`).
- **38px** — small chips/steppers minimum (`min-h-[38px]`, checklist boxes
  28px are hit-padded by the full-width row button).

## 5. Shadows — hard, blurred never

| Token              | Value                       | Job                 |
| ------------------ | --------------------------- | ------------------- |
| `--shadow-hard-xs` | `1px 1px 0 0 var(--color-ink)` | pressed SM key    |
| `--shadow-hard-sm` | `2px 2px 0 0 …`             | rest SM key         |
| `--shadow-hard`    | `4px 4px 0 0 …`             | rest key / card     |
| `--shadow-hard-s3` | `3px 3px 0 0 …`             | hovering SM key     |
| `--shadow-hard-lg` | `6px 6px 0 0 …`             | hovering card/key   |
| `--shadow-hard-xl` | `8px 8px 0 0 …`             | hovering `.hover-lift-lg` |

The four-step ladder is sm/hard/lg/xl; xs + s3 exist ONLY as press-physics
companions. Shadow color is `--color-ink`, i.e. theme-aware by token.
**Ad-hoc `shadow-[Npx…]` literals are banned** — structural exceptions are
listed in §9.

## 6. Motion tokens

| Token           | Value                              | Meaning                |
| --------------- | ---------------------------------- | ---------------------- |
| `--dur-press`   | **120ms**                          | key going down         |
| `--dur-key`     | **140ms**                          | release / general      |
| `--ease-key`    | ease-out                           |                        |
| `--dur-lift`    | 180ms                              | card hover raise       |
| `--dur-reveal`  | 200ms (+`--stagger` 40ms/row)      | receipt-line           |
| `--dur-bounce`  | 220ms `--ease-bounce` spring       | theme knob             |
| `--dur-blink`   | 1.2s steps(2)                      | footer cursor          |
| `--dur-burst`   | 520ms                              | favorite CRUMB burst   |

`prefers-reduced-motion: reduce` collapses ALL durations to 1ms **and**
zeroes every press/lift `translate` (physics keep the shadow swap, motion
dies).

## 7. THE PRESS MODEL — global grammar

```
KEYS PRESS · LINKS UNDERLINE · LINKED CARDS LIFT ONLY
```

- **Keys** (buttons, chips, toggles, menu rows, header rail): the `.pressable`
  family. Full keys rest 4px → hover **(−2,−2)+6** → active **(2,2)+2**;
  SM keys rest 2px → hover **(−1,−1)+3** → active **(1,1)+1**. The drawn
  shadow's bottom edge stays **pinned** at the rest offset in all three
  states — the element slides *inside* its shadow, the shadow never follows.
  Release runs on `--dur-key`, press-in on `--dur-press`.
- **Text links**: color/underline transitions only. No shadow, no translate,
  ever.
- **Linked cards** (`.hover-lift`, `.hover-lift-lg`): hover lift only —
  `:active` must NOT translate.
- Focus: global `:focus-visible { outline: 2px solid var(--color-brand);
  outline-offset: 2px }` — components do not invent their own rings.
- Utilities are **unlayered on purpose** (Tailwind v4 cascade: utilities
  layer would beat them); `Button` and its `RetroButton` compatibility
  wrapper carry the physics internally (`pressable` for regular keys,
  `pressable-sm` for compact keys) so consumers never hand-wire it.

Adopted surfaces: header rail (cart/account/search/favorites/sign-in/lang/
theme), mobile drawer, bottom navigation, RetroButton, ScaleMultiplier ×N
chips, builder group-filter chips, calculator unit toggle + chips, editor
tab/publish buttons, account-menu trigger+rows, add-to-cart, cart/me screens,
drawer close key.

## 8. Components

### Shared component parents

- `Button` in `src/components/ui/button.tsx` is the single visual parent for
  action keys. Its tones use the BYTE palette, square 2px ink frame, mono
  label, hard press physics, and shared focus treatment. `RetroButton` is a
  compatibility wrapper that maps the product-facing tone names onto the
  same variants; do not add a second button style family.
- `Surface` in `src/components/ui/surface.tsx` is the shared parent for
  cards and content boxes. Use `raised`, `raised-sm`, `raised-lg`,
  `raised-xl`, `flat`, `inset`, `muted`, or `dashed`; keep padding and layout
  on the consumer.
  The matching `.surface-*` CSS classes are defined once in `globals.css`.
- `Badge` in `src/components/ui/badge.tsx` is the shared parent for compact
  metadata and state labels. Choose a semantic variant (`neutral`, `brand`,
  `success`, `mustard`, `solidBrand`, `solidLeaf`, `vertical`,
  `verticalMuted`, or `outline`)
  instead of rebuilding a border, fill, and type treatment at each use site.
- Inputs, textareas, selects and checkboxes inherit the same square frame,
  warm surfaces, ink borders, visible global focus, and token-based states.
  Keep validation and layout classes local; do not restyle these controls
  with a competing rounded/shadow system.
- Native `button`, `input`, `textarea`, and `select` elements also receive a
  low-specificity baseline in `globals.css`; shared component variants and
  local utility classes can still set their size and semantic state.
  Bright mustard uses `--color-ink-on-accent` so its text stays readable in
  both themes while the main ink token inverts for dark mode.

### RetroButton — five canonical action tones

`primary` accessible deep red · `secondary` surface · `success` deep leaf ·
`mustard` highlight · `ghost` transparent. Always: 2px ink border,
rounded-none, mono uppercase, internal press physics. Use the brighter brand
red for small accents; its contrast is too low for small button text.

### Wordmark locks

`BYTE` display face + brand-red dot **glued** to the E (zero gap — the dot
is the letterform's period). Dot is `#e8432d` in BOTH themes. Clear space
= one dot-height (em-based). Under 20px logical height the wordmark
collapses to the dot alone. The blinking caret belongs ONLY to the footer
lock.

### Theme switch — THE SWITCH

48px track, CRUMB asleep/awake mascot knob, crisp 16×16 sprite,
CSS-driven off `[data-theme]` (no flash pre-hydration), bounce on `--dur-bounce`.

## 9. Exceptions ledger (audited)

- `mobile-drawer.tsx` sheet edge `shadow-[0_-4px_0_0_var(--color-ink)]` —
  structural upward sheet anchor (directional chrome, not press); token
  color kept.
- `components/ui/sidebar.tsx` — vendored shadcn primitive, **0 importers**
  (dead code; delete with the next ui/ prune).

## 10. Copy-paste token block (canonical values — mirrors `@theme` in globals.css)

```css
:root {
  /* palette (light identity) */
  --color-cream: #f6f0e1;
  --color-surface: #fffdf6;
  --color-surface-dim: #ede4cd;
  --color-ink: #211a12;
  --color-ink-on-accent: #211a12; /* fixed dark text on mustard/accent fills */
  --color-ink-soft: #5c5344;
  --color-line: #d9cdb2;
  --color-brand: #e8432d;
  --color-brand-deep: #c2321f;
  --color-mustard: #f2b72e;
  --color-leaf: #2e9c5c;
  --color-leaf-deep: #1e7a45;
  --color-crust: #7a4a2b;
  --color-olive: #7e7c3f;
  --color-bread: #fffdf6; /* CRUMB art — fixed bright both themes */
  /* warm-night extras (dark theme swaps palette; these stay) */
  --color-amber: #e8b04b;
  --color-amber-dim: #8a6a34;

  /* shadows — hard, theme-aware via --color-ink */
  --shadow-hard-xs: 1px 1px 0 0 var(--color-ink);
  --shadow-hard-sm: 2px 2px 0 0 var(--color-ink);
  --shadow-hard:    4px 4px 0 0 var(--color-ink);
  --shadow-hard-s3: 3px 3px 0 0 var(--color-ink);
  --shadow-hard-lg: 6px 6px 0 0 var(--color-ink);
  --shadow-hard-xl: 8px 8px 0 0 var(--color-ink);

  /* spacing ladder (px) */
  --sp-1: 4px;   --sp-2: 8px;   --sp-3: 12px;  --sp-4: 16px;
  --sp-5: 20px;  --sp-6: 24px;  --sp-8: 32px;  --sp-10: 40px;
  --sp-14: 56px; --sp-24: 96px;

  /* type scale (px) */
  --fs-900: 56px; --fs-800: 40px; --fs-700: 28px; --fs-600: 22px;
  --fs-500: 18px; --fs-400: 16px; --fs-300: 14px; --fs-200: 13px;
  --fs-150: 12px; --fs-100: 11px; --fs-50: 10px;

  /* motion */
  --dur-press: 120ms;
  --dur-key: 140ms;
  --ease-key: ease-out;
  --dur-lift: 180ms;
  --dur-reveal: 200ms;
  --stagger: 40ms;
  --dur-bounce: 220ms;
  --ease-bounce: cubic-bezier(0.34, 1.56, 0.64, 1);
  --dur-blink: 1.2s;
  --dur-burst: 520ms;
}
```

`globals.css @theme` is the literal source; this block mirrors it. If they
drift, globals wins and this file is corrected in the same change.

## 11. Audit commands

```powershell
# zero ad-hoc press physics outside globals.css utilities
Get-ChildItem src -Recurse -Include *.tsx | Select-String 'active:translate'
# arbitrary shadow literals (§5 ban; §9 lists the two allowed)
Get-ChildItem src -Recurse -Include *.tsx,*.ts | Select-String 'shadow-\['
# theme-blind ink (must be 0)
Get-ChildItem src -Recurse -Include *.tsx,*.ts,*.css | Select-String '#1a1a1a'
```
