# BYTE — SEO / JSON-LD

Single source of truth: **`src/lib/seo/jsonld.ts`** (pure builders) +
**`src/lib/seo/validate.ts`** (pure validators). Pages never hand-write
structured data — they resolve inputs at the repository choke point
(`getRecipeSeoContext` / `getArticleSeoContext` in `@/data`) and drop the
builder result into a `<script type="application/ld+json">`.
(ARCHITECTURE §11 states the same rule.)

## What is emitted, and where

| Page | Types |
| --- | --- |
| every public page (via `<PublicShell>`) | **WebSite** + SearchAction (`/search?q={search_term_string}` → sitelinks searchbox) |
| `/` (home) | **ItemList** — featured recipes (top 6, same list the page renders) |
| `/recipes` | **ItemList** — all recipe families (name, absolute url, image) |
| `/recipes?vertical=X` | **ItemList** — only families in world X (honest `numberOfItems`) |
| `/recipes/:slug` | **Recipe** (first/default variation) + **BreadcrumbList** ×3 + **FAQPage** when rows exist |
| `/recipes/:slug/:variation` | **Recipe** + **BreadcrumbList** ×4 (Home → Recipes → Family → Variation) + **FAQPage** |
| `/log` | **ItemList** — published notes, newest first |
| `/log/:slug` | **Article** + **BreadcrumbList** ×3 |
| `/shop/:slug` | Product + Offer + Breadcrumb (⚠ pre-SEO1 inline — pending migration; see Future) |

Recipe specifics worth knowing:

- **Images**: raster sources emit the three Google ratios (1:1 720px,
  4:3 800px, 16:9 1200px — all ≥50k px) as `/_next/image` URLs; SVG
  sources (the current seed set) fall back to ONE direct absolute URL —
  the optimizer refuses SVGs by default, so a dead URL is never emitted.
  The two non-default widths are registered in `next.config.ts`
  (`images.imageSizes`).
- **Durations** are ISO-8601 from `minToIso` (total = prep + cook + rest).
- **Cuisine** comes ONLY from a `heritage`-group tag (ONT1 §11); no
  heritage tag → the key is omitted, never invented.
- **Gating honesty**: while BYTE CLUB gating is ON, instructions mirror the
  FREE view — locked (pro) steps are dropped from `recipeInstructions`.

## Validation rules (`src/lib/seo/validate.ts`)

Every validator checks `@context` + `@type` and runs the zero-tolerance
engagement sweep. They return `{ valid, errors[] }` and are pinned in
`validate.test.ts` — including ROUND-TRIP cases: every builder output must
pass its validator (the two modules can silently drift otherwise).

- `validateRecipe` — name · image array ≥1 (ImageObjects must clear the
  50k-pixel floor) · prepTime/cookTime/totalTime ISO durations ·
  recipeIngredient non-empty strings · instructions with dense 1..n
  positioned non-empty steps · nutrition ABSENT or numeric-unit values ·
  keywords not duplicating category/cuisine · cuisine omitted or (with
  `heritageNames` ctx) heritage-tagged · ISO dates when present.
- `validateArticle` — headline · author with name · ISO `datePublished`
  (+ optional `dateModified`).
- `validateItemList` — `itemListElement` non-empty · positions ascending
  without duplicates (dense 1..n by default, explicit allowed) · urls
  absolute · `numberOfItems` consistent.
- `validateWebSite` — `potentialAction` SearchAction · absolute
  `urlTemplate` containing `{search_term_string}` · `query-input` exactly
  `"required name=search_term_string"`.

### The no-ratings policy (HONESTY)

`aggregateRating`, `reviewCount`, `ratingValue` (and any nested
occurrence) are **rejected everywhere, always**, until real user reviews
exist and a reviews pipeline ships them. A fabricated rating is worse than
no rich result: it is a manual-action risk and a lie. When ratings land,
this rule moves from "never" to "only from real, queryable review data at
the repo choke point".

## Testing procedure

1. **Unit** (CI gate): `bunx vitest run src/lib/seo` — builder pins +
   validator round-trips.
2. **Live extraction** (any env): fetch a page, parse every
   `<script type="application/ld+json">` and feed each to its validator,
   e.g.

   ```bash
   curl -s https://byte.food/recipes/napoletana-pizza/avpn-traditional \
     | grep -o '<script type="application/ld+json">[^<]*</script>'
   ```

   (or the throwaway `.mjs` extractor pattern used in SEO1b:
   matchAll + `JSON.parse` + `validateRecipe`).
3. **Google**: Rich Results Test on the live URL —
   `https://search.google.com/test/rich-results?url=<encoded-url>` —
   one pass per type: Recipe (variation page), Article (`/log/…`),
   ItemList (`/recipes`), WebSite (`/`). Expect: Recipe valid (image
   warnings ONLY while seeds are SVG), FAQ detected, breadcrumbs detected,
   sitelinks searchbox recognized.
4. **Search Console**: after deploy, URL-inspect one page per type; the
   structured-data panel must show zero errors.

## Future

- **Shop migration (known exception to the single-source rule):**
  `/shop/:slug` today emits Product + Offer JSON-LD from a PRE-SEO1 inline
  block (built from real data: name, SKU, parsed IRR price, in_stock
  availability — no fabricated ratings). Moving it into `jsonld.ts` is a
  one-pass wiring job, like SEO1b did for recipes/log.
- ItemList for `/shop`, `/tags/:slug` (CollectionPage already exists on
  tags) — same builders, one wiring pass each.
- **Rating/review emission** only with COM1-era real review data (see the
  no-ratings policy above).
- Breadcrumb for `/club` and partner pages when they gain real depth.
