# SEO Audit Context — BYTE

Snapshot 2026-10-30; repository inspection includes uncommitted changes. No production crawl or live status verification.

## 1. Project Overview & Business Logic
BYTE is a digital food culture platform with recipes and variations, articles, products, calculators, creator profiles and paid memberships (`src/app/(site)`, `prisma/schema.prisma`). Persian and English share URLs. Persian is the default; client language selection persists in localStorage and updates HTML lang/dir (`src/context/language-context.tsx`). English has no independently verified indexable URL structure or hreflang.

## 2. Tech Stack & Rendering Architecture
`package.json`: Next ^16.4.3, React ^19, Prisma 6.12.0, TypeScript ^5, Tailwind ^4, NextAuth ^4.24.11, pnpm 11.25.0; PostgreSQL datasource. Next App Router renders server HTML with hydrated client components, not a uniform empty SPA. Article and product detail routes declare generateStaticParams and revalidate 60. Recipe family and variation explicitly set force-dynamic despite also declaring revalidate and generateStaticParams. Personalized/preview routes are dynamic. Actual initial HTML and caching require release-server verification. `next.config.ts` specifies standalone output.

## 3. Routing & URL Structure
Filesystem routes below strip route groups. Public content uses slugs; admin edit routes use IDs. Search uses `q`; catalog state includes `page` and `pageSize`. Verify exact filter and canonical behavior per screen.

| Route | Source |
|---|---|
| `/recipes/[slug]/bake` | `src/app/(cook)/recipes/[slug]/bake/page.tsx` |
| `/recipes/[slug]/brew` | `src/app/(cook)/recipes/[slug]/brew/page.tsx` |
| `/recipes/[slug]/cook` | `src/app/(cook)/recipes/[slug]/cook/page.tsx` |
| `/recipes/[slug]/mix` | `src/app/(cook)/recipes/[slug]/mix/page.tsx` |
| `/about` | `src/app/(site)/about/page.tsx` |
| `/account/complete-username` | `src/app/(site)/account/complete-username/page.tsx` |
| `/cart` | `src/app/(site)/cart/page.tsx` |
| `/club` | `src/app/(site)/club/page.tsx` |
| `/contact` | `src/app/(site)/contact/page.tsx` |
| `/creators/[handle]` | `src/app/(site)/creators/[handle]/page.tsx` |
| `/favorites` | `src/app/(site)/favorites/page.tsx` |
| `/forgot-password` | `src/app/(site)/forgot-password/page.tsx` |
| `/join` | `src/app/(site)/join/page.tsx` |
| `/log/[slug]` | `src/app/(site)/log/[slug]/page.tsx` |
| `/log` | `src/app/(site)/log/page.tsx` |
| `/login` | `src/app/(site)/login/page.tsx` |
| `/me` | `src/app/(site)/me/page.tsx` |
| `/members/[username]` | `src/app/(site)/members/[username]/page.tsx` |
| `/` | `src/app/(site)/page.tsx` |
| `/partners/[slug]` | `src/app/(site)/partners/[slug]/page.tsx` |
| `/partners` | `src/app/(site)/partners/page.tsx` |
| `/payments/mock/checkout` | `src/app/(site)/payments/mock/checkout/page.tsx` |
| `/payments/mock/new` | `src/app/(site)/payments/mock/new/page.tsx` |
| `/payments/result` | `src/app/(site)/payments/result/page.tsx` |
| `/playlists/[slug]` | `src/app/(site)/playlists/[slug]/page.tsx` |
| `/playlists` | `src/app/(site)/playlists/page.tsx` |
| `/preview/recipes/[slug]/[variation]` | `src/app/(site)/preview/recipes/[slug]/[variation]/page.tsx` |
| `/preview/recipes/[slug]` | `src/app/(site)/preview/recipes/[slug]/page.tsx` |
| `/recipes/[slug]/[variation]` | `src/app/(site)/recipes/[slug]/[variation]/page.tsx` |
| `/recipes/[slug]` | `src/app/(site)/recipes/[slug]/page.tsx` |
| `/recipes` | `src/app/(site)/recipes/page.tsx` |
| `/register` | `src/app/(site)/register/page.tsx` |
| `/reset-password` | `src/app/(site)/reset-password/page.tsx` |
| `/search` | `src/app/(site)/search/page.tsx` |
| `/shop/[slug]` | `src/app/(site)/shop/[slug]/page.tsx` |
| `/shop` | `src/app/(site)/shop/page.tsx` |
| `/tags/[slug]` | `src/app/(site)/tags/[slug]/page.tsx` |
| `/tags` | `src/app/(site)/tags/page.tsx` |
| `/tools/[slug]` | `src/app/(site)/tools/[slug]/page.tsx` |
| `/tools/dough` | `src/app/(site)/tools/dough/page.tsx` |
| `/tools` | `src/app/(site)/tools/page.tsx` |
| `/tools/production` | `src/app/(site)/tools/production/page.tsx` |
| `/verify-email` | `src/app/(site)/verify-email/page.tsx` |
| `/worlds/[slug]` | `src/app/(site)/worlds/[slug]/page.tsx` |
| `/writers/[slug]` | `src/app/(site)/writers/[slug]/page.tsx` |
| `/admin/approvals` | `src/app/admin/(panel)/approvals/page.tsx` |
| `/admin/articles/[id]/edit` | `src/app/admin/(panel)/articles/[id]/edit/page.tsx` |
| `/admin/articles/[id]` | `src/app/admin/(panel)/articles/[id]/page.tsx` |
| `/admin/articles/new` | `src/app/admin/(panel)/articles/new/page.tsx` |
| `/admin/articles` | `src/app/admin/(panel)/articles/page.tsx` |
| `/admin/comments` | `src/app/admin/(panel)/comments/page.tsx` |
| `/admin/content` | `src/app/admin/(panel)/content/page.tsx` |
| `/admin/creator/analytics` | `src/app/admin/(panel)/creator/analytics/page.tsx` |
| `/admin/creator` | `src/app/admin/(panel)/creator/page.tsx` |
| `/admin/creator/profile` | `src/app/admin/(panel)/creator/profile/page.tsx` |
| `/admin/creator/profile/verify` | `src/app/admin/(panel)/creator/profile/verify/page.tsx` |
| `/admin/creator/recipes/new` | `src/app/admin/(panel)/creator/recipes/new/page.tsx` |
| `/admin/creator/recipes` | `src/app/admin/(panel)/creator/recipes/page.tsx` |
| `/admin/creator/referrals` | `src/app/admin/(panel)/creator/referrals/page.tsx` |
| `/admin/import` | `src/app/admin/(panel)/import/page.tsx` |
| `/admin/ingredients` | `src/app/admin/(panel)/ingredients/page.tsx` |
| `/admin/media` | `src/app/admin/(panel)/media/page.tsx` |
| `/admin/members` | `src/app/admin/(panel)/members/page.tsx` |
| `/admin` | `src/app/admin/(panel)/page.tsx` |
| `/admin/partners` | `src/app/admin/(panel)/partners/page.tsx` |
| `/admin/playlists` | `src/app/admin/(panel)/playlists/page.tsx` |
| `/admin/products/[id]/edit` | `src/app/admin/(panel)/products/[id]/edit/page.tsx` |
| `/admin/products/[id]` | `src/app/admin/(panel)/products/[id]/page.tsx` |
| `/admin/products/new` | `src/app/admin/(panel)/products/new/page.tsx` |
| `/admin/products` | `src/app/admin/(panel)/products/page.tsx` |
| `/admin/recipes/[id]/[variation]/edit` | `src/app/admin/(panel)/recipes/[id]/[variation]/edit/page.tsx` |
| `/admin/recipes/[id]/edit` | `src/app/admin/(panel)/recipes/[id]/edit/page.tsx` |
| `/admin/recipes/[id]` | `src/app/admin/(panel)/recipes/[id]/page.tsx` |
| `/admin/recipes/new` | `src/app/admin/(panel)/recipes/new/page.tsx` |
| `/admin/recipes` | `src/app/admin/(panel)/recipes/page.tsx` |
| `/admin/settings` | `src/app/admin/(panel)/settings/page.tsx` |
| `/admin/tags` | `src/app/admin/(panel)/tags/page.tsx` |
| `/admin/users/[id]/edit` | `src/app/admin/(panel)/users/[id]/edit/page.tsx` |
| `/admin/users` | `src/app/admin/(panel)/users/page.tsx` |
| `/admin/verifications` | `src/app/admin/(panel)/verifications/page.tsx` |
| `/admin/login` | `src/app/admin/login/page.tsx` |
| `/admin/security` | `src/app/admin/security/page.tsx` |
| `/admin/setup` | `src/app/admin/setup/page.tsx` |
| `/auth/partner-redirect` | `src/app/auth/partner-redirect/page.tsx` |
| `/partner` | `src/app/partner/(dash)/page.tsx` |
| `/partner/products/[id]/edit` | `src/app/partner/(dash)/products/[id]/edit/page.tsx` |
| `/partner/products/new` | `src/app/partner/(dash)/products/new/page.tsx` |
| `/partner/products` | `src/app/partner/(dash)/products/page.tsx` |
| `/partner/recipes/[id]/edit` | `src/app/partner/(dash)/recipes/[id]/edit/page.tsx` |
| `/partner/recipes/new` | `src/app/partner/(dash)/recipes/new/page.tsx` |
| `/partner/recipes` | `src/app/partner/(dash)/recipes/page.tsx` |
| `/partner/apply` | `src/app/partner/apply/page.tsx` |

## 4. Database Models & CMS/Admin Capabilities
Prisma model inventory: `User`, `UserIdentity`, `AdminSession`, `AdminMfaRecoveryCode`, `AdminAuditEvent`, `Favorite`, `SavedFormula`, `ProductionProject`, `Comment`, `Vertical`, `Ingredient`, `Tag`, `Recipe`, `RecipeVariation`, `FormulaItem`, `Article`, `ContentPlaylist`, `ContentPlaylistItem`, `Product`, `ProductVariant`, `Partner`, `Category`, `MembershipPlan`, `Subscription`, `Payment`, `MembershipAuditEvent`, `ClubEvent`, `Setting`, `Media`, `PageView`, `PageViewDaily`. Schema declarations below are exact. Recipe, Article, Product and Category have bilingual meta title/description fields; their existence does not prove public pages consume them. There is no universally shared dedicated canonical, noIndex, OG image, alt text or schema JSON contract. Admin exists under `src/app/admin`; article editor exposes bilingual meta title/description (`articles/[id]/editor/article-editor.tsx`); legacy editor uses textarea and flattens body blocks (`articles/[id]/edit/page.tsx`). Other editors require separate UI verification.

### Ingredient
```prisma
model Ingredient {
  id                 String    @id // e.g. "farina-00"
  nameFa             String
  nameEn             String
  type               String // "flour" | "water" | "salt" | "leaven" | "fat" | "additive" (open)
  /// Approximate water-content factor used only by bakery dough hydration
  /// for ingredients whose bakery group is LIQUIDS. It does not affect
  /// nutrition or other recipe/tool calculations. Neutral default = 1.0.
  waterFactor        Float     @default(1.0)
  /// measurement unit (R4b-2) — e.g. "g"; registry data, admin-managed
  unit               String?
  /// PHASE 1.1 — nutrition reference values per 100 g (nullable until
  /// lab/USDA-style data is filled in; all additive, no backfill needed)
  caloriesPer100g    Float?
  proteinPer100g     Float?
  carbsPer100g       Float?
  fatPer100g         Float?
  fiberPer100g       Float?
  /// ONT3b — provenance for the panel above: which source filled it
  /// ("usda-sr-legacy" | "usda-foundation" | "manual" | …) and when. Additive and NULL until a
  /// row is touched by an import or a curator — the panel itself stays the
  /// source of truth for "known vs unknown" (G1: NULL ≠ 0).
  nutritionSource    String?
  nutritionUpdatedAt DateTime?
  /// ONT1 — MASTER INGREDIENT fields. Ontology IDs are NULLABLE on purpose
  /// (G9): foodon/gtin mapping is curated data-entry later, never a migration.
  foodonId           String?
  gtin               String?
  /// mass↔volume bridge for future package sizing (g per ml), e.g. water 1.0
  densityGperMl      Float?
  /// Ingredient-specific mass of one BYTE recipe cup (240 ml); nullable unless curated.
  cupWeightG         Float?
  /// Representative mass for one count unit; nullable because pieces vary by size.
  pieceWeightG       Float?
  /// per-vertical default builder group, e.g. {"bakery":"FLOURS","cooking":"BASE"}
  defaultGroupJson   Json?
  createdAt          DateTime  @default(now())
  updatedAt          DateTime  @updatedAt

  items     FormulaItem[]
  /// ONT1 — worlds this ingredient belongs to (implicit IngredientVertical)
  verticals Vertical[]
  /// ONT1 — facet tags (allergens are the EU-14 group of `Tag`); shared
  /// registry with recipes — facets are tag groups, never new tables
  tags      Tag[]

  @@index([type])
}
```

### Tag
```prisma
model Tag {
  id        String   @id @default(cuid())
  slug      String   @unique
  nameFa    String
  nameEn    String
  /// T1 — tag group for filtering/badging (main-ingredient | season |
  /// meal-time | cost | article-type | hydration); null = ungrouped legacy tag
  group     String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  recipes     Recipe[]
  articles    Article[]
  products    Product[]
  /// ONT1 — ingredients carrying this facet tag (EU-14 allergens live here)
  ingredients Ingredient[]

  @@index([group])
}
```

### Recipe
```prisma
model Recipe {
  id                    String     @id @default(cuid())
  slug                  String     @unique
  verticalId            String
  vertical              Vertical   @relation(fields: [verticalId], references: [id])
  secondaryVerticals    Vertical[] @relation("RecipeSecondaryVerticals")
  category              String? // raw JSON category — hierarchical Category links later
  titleFa               String
  titleEn               String
  descriptionFa         String
  descriptionEn         String
  storyFa               Json // string[]
  storyEn               Json // string[]
  image                 String
  difficulty            String // "easy" | "medium" | "advanced" (open)
  prepMin               Int
  cookMin               Int
  /// PHASE 1.1 — extended recipe fields (additive: nullable or defaulted).
  /// NOTE: `difficulty String` + `prepMin Int` above ALREADY cover the
  /// requested `difficulty String?` / `prepTimeMin Int?` semantics — no
  /// duplicate columns added for those.
  /// Structured nutrition per serving — open JSON shape (calories, protein_g, …)
  nutritionJson         Json?
  /// Required equipment — open JSON shape (slug string[] or objects)
  equipmentJson         Json?
  /// Ordered bilingual tip blocks — open JSON shape (StepBlock-like)
  tipsJson              Json?
  /// Servings yield for the nutrition/serving math (owner spec: default 4)
  servings              Int        @default(4)
  /// Public recipe pages show the formula/scaling controls only when enabled.
  showFormulaCalculator Boolean    @default(true)
  /// T1 — rich content port (all nullable: existing rows render byte-identical)
  /// NOTE: `cookMin Int` ALREADY exists above (required); the spec's
  /// `cookMin Int?` is covered by it — only restMin is added.
  restMin               Int?
  videoUrl              String?
  /// FAQ — [{ q_fa, q_en, a_fa, a_en }]
  faqJson               Json?
  /// Schedule timeline — [{ title_fa, title_en, desc_fa, desc_en }]
  scheduleJson          Json?
  /// Care blocks — { storage_fa, storage_en, reheat_fa, reheat_en, freeze_fa, freeze_en }
  careJson              Json?
  /// R1/P3 — vertical-specific builder repeaters (all nullable: every
  /// existing row renders byte-identical; registry = content-json.ts)
  /// Troubleshooting — [{ problem_fa, problem_en, cause_fa, cause_en, fix_fa, fix_en }]
  troubleshootingJson   Json?
  /// Temperature guide — [{ stage_fa, stage_en, temp, note_fa, note_en }]
  tempGuideJson         Json?
  /// Substitutions — [{ ingredient_fa, ingredient_en, substitute_fa, substitute_en, ratio_fa?, ratio_en?, note_fa?, note_en? }]
  substitutionsJson     Json?
  /// Coffee brew panel — { temp_c?, time_min?, grind_fa?, grind_en?, ratio_label? }
  brewParamsJson        Json?
  /// Drinks serve panel — { glass_fa?, glass_en?, ice?, serve_temp?, note_fa?, note_en? }
  serveParamsJson       Json?
  safetyFa              String?
  safetyEn              String?
  whyWorksFa            String?
  whyWorksEn            String?
  featured              Boolean    @default(false)
  published             Boolean    @default(true)
  isPro                 Boolean    @default(false)
  /// Required subscription level for this recipe: public | club | pro.
  accessLevel           String     @default("public")
  statusFa              String     @default("published") // per-locale status (R3-M)
  statusEn              String     @default("published")
  /// SEO (R4b-1) — mirrors the Category SEO convention
  metaTitleFa           String?
  metaTitleEn           String?
  metaDescriptionFa     String?
  metaDescriptionEn     String?
  /// ORDERED tag slug list (chip order) — the implicit m2m carries no order;
  /// seed fills this in JSON order, R4 admin must keep it in sync with `tags`.
  tagSlugs              Json?
  relatedRecipeIds      Json // slug string[]
  relatedArticleIds     Json // slug string[]
  relatedProductIds     Json // slug string[]
  relatedToolIds        Json     @default("[]") // live calculator slug string[]
  /// C1 AUTHOR ATTRIBUTION — nullable; SetNull keeps content working if
  /// the author user is ever deleted
  authorId              String?
  author                User?      @relation(fields: [authorId], references: [id], onDelete: SetNull)
  /// PHASE 3A — partner-submitted recipe (null = BYTE-owned editorial)
  partnerId             String?
  partner               Partner?   @relation(fields: [partnerId], references: [id], onDelete: SetNull)
  /// PHASE 3A — moderation state; "approved" default keeps every existing
  /// BYTE-owned recipe public with zero behavior change
  approvalStatus        String     @default("approved") // pending|approved|rejected
  createdAt             DateTime   @default(now())
  updatedAt             DateTime   @updatedAt

  variations    RecipeVariation[]
  tags          Tag[]
  playlistItems ContentPlaylistItem[]

  @@index([verticalId])
  @@index([published, featured])
  @@index([approvalStatus])
  @@index([authorId])
}
```

### RecipeVariation
```prisma
model RecipeVariation {
  id                     String   @id @default(cuid())
  recipeId               String
  recipe                 Recipe   @relation(fields: [recipeId], references: [id], onDelete: Cascade)
  /// Public author attribution belongs to this written variation. Recipe.authorId remains internal ownership.
  authorId               String?
  author                 User?    @relation("RecipeVariationAuthor", fields: [authorId], references: [id], onDelete: SetNull)
  slug                   String
  nameFa                 String
  nameEn                 String
  source                 String
  // formula target — embedded (spec has no separate Formula model)
  targetPieces           Int
  targetWeightPerPieceG  Float
  // fermentation — embedded
  fermentType            String
  fermentHours           Float
  fermentTempC           Float
  /// Optional override for the family-level difficulty; null inherits Recipe.difficulty.
  difficulty             String?
  /// Optional per-variation serving count; null inherits the recipe default.
  servings               Int?
  /// Ordered related-content slugs, specific to this variation.
  relatedArticleIds      Json     @default("[]")
  relatedProductIds      Json     @default("[]")
  relatedToolIds         Json     @default("[]")
  // method — bilingual StepBlock[] (CHANGE 3 shape) as JSON
  steps                  Json
  published              Boolean  @default(true)
  isPro                  Boolean  @default(false)
  /// Required subscription level for this variation: public | club | pro.
  accessLevel            String   @default("public")
  statusFa               String   @default("published")
  statusEn               String   @default("published")
  /// PRO NOTES — premium field (R4b-1 Bread Builder), gated by isPro
  proNotesFa             String?
  proNotesEn             String?
  /// PREFERMENT (R4b-1) — biga/poolish/levain/starter; folded into totals
  /// by src/lib/bread-math.ts. Nullable = group absent.
  prefermentType         String?
  prefermentFlourPct     Float?
  prefermentHydrationPct Float?
  prefermentYeastPct     Float?
  /// LEAVENING group: starter/levain hydration % question (spec S5)
  starterHydrationPct    Float?
  /// TOPPING/GLAZE + BAKING PROFILE (R4b-1) — open shapes per spec
  toppingJson            Json?
  bakingProfileJson      Json?
  /// UNIFIED QUANTITY MODEL — how formula quantities are edited/interpreted:
  /// "bakers" (baker's %, legacy default) | "standard" (amount + unit) | "ratio" (parts)
  measureMode            String   @default("bakers")
  /// ratio-mode label, e.g. "1:15" (ratio mode only)
  ratioLabel             String?
  createdAt              DateTime @default(now())
  updatedAt              DateTime @updatedAt

  items FormulaItem[]

  @@unique([recipeId, slug])
  @@index([recipeId])
  @@index([authorId, published])
}
```

### Article
```prisma
model Article {
  id                String   @id @default(cuid())
  slug              String   @unique
  verticalId        String
  vertical          Vertical @relation(fields: [verticalId], references: [id])
  titleFa           String
  titleEn           String
  excerptFa         String
  excerptEn         String
  bodyFa            Json // string[]
  bodyEn            Json // string[]
  cover             String
  publishDate       DateTime
  published         Boolean  @default(true)
  isPro             Boolean  @default(false)
  /// Required subscription level for this article: public | club | pro.
  accessLevel       String   @default("public")
  /// Public dossiers intentionally published as quality previews for the club offer.
  isSample           Boolean  @default(false)
  statusFa          String   @default("published")
  statusEn          String   @default("published")
  /// SEO (R4b-2) — mirrors the Recipe/Category SEO convention
  metaTitleFa       String?
  metaTitleEn       String?
  metaDescriptionFa String?
  metaDescriptionEn String?
  /// ORDERED tag slug list (chip order) — see Recipe.tagSlugs note.
  tagSlugs          Json?
  relatedRecipeIds  Json
  relatedArticleIds Json
  relatedProductIds Json
  /// C1 AUTHOR ATTRIBUTION — nullable; SetNull keeps content working if
  /// the author user is ever deleted
  authorId          String?
  author            User?    @relation(fields: [authorId], references: [id], onDelete: SetNull)
  /// T1 — rich content port (all nullable)
  /// Takeaways — string[] of { text_fa, text_en }
  takeawaysJson     Json?
  /// Series grouping — articles with the same seriesName are siblings
  seriesName        String?
  seriesPosition    Int?
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  tags          Tag[]
  playlistItems ContentPlaylistItem[]

  @@index([verticalId])
  @@index([publishDate])
  @@index([authorId])
  @@index([seriesName])
}
```

### Product
```prisma
model Product {
  id                String    @id @default(cuid())
  slug              String    @unique
  verticalId        String?
  vertical          Vertical? @relation(fields: [verticalId], references: [id])
  nameFa            String
  nameEn            String
  blurbFa           String
  blurbEn           String
  priceFa           String?
  priceEn           String?
  image             String?
  /// "why we chose it" — editorial field (R4b-2), admin-managed
  whyChoseFa        String?
  whyChoseEn        String?
  /// storefront flags (R4b-2)
  inStock           Boolean   @default(true)
  sku               String?   @unique
  /// gallery beyond the primary image (R4b-2)
  imagesJson        Json?
  /// raw category string (Recipe.category convention) — hierarchical links later
  category          String?
  published         Boolean   @default(true)
  isPro             Boolean   @default(false)
  statusFa          String    @default("published")
  statusEn          String    @default("published")
  /// SEO meta fields — mirrors Recipe/Article SEO convention
  metaTitleFa       String?
  metaTitleEn       String?
  metaDescriptionFa String?
  metaDescriptionEn String?
  /// ORDERED tag slug list (chip order) — see Recipe.tagSlugs note.
  tagSlugs          Json?
  relatedRecipeIds  Json
  relatedArticleIds Json
  relatedProductIds Json
  createdAt         DateTime  @default(now())
  updatedAt         DateTime  @updatedAt

  tags           Tag[]
  variants       ProductVariant[]
  /// PHASE 3A — partner-submitted product (null = BYTE-owned editorial)
  partnerId      String?
  partner        Partner?         @relation(fields: [partnerId], references: [id], onDelete: SetNull)
  /// PHASE 3A — moderation state; "approved" default keeps every existing
  /// BYTE-owned product public with zero behavior change
  approvalStatus String           @default("approved") // pending|approved|rejected

  @@index([verticalId])
  @@index([published])
  @@index([approvalStatus])
}
```

### ProductVariant
```prisma
model ProductVariant {
  id        String   @id @default(cuid())
  productId String
  product   Product  @relation(fields: [productId], references: [id], onDelete: Cascade)
  nameFa    String?
  nameEn    String?
  sku       String?  @unique
  priceFa   String?
  priceEn   String?
  meta      Json?
  published Boolean  @default(true)
  isPro     Boolean  @default(false)
  statusFa  String   @default("published")
  statusEn  String   @default("published")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([productId])
}
```

### Category
```prisma
model Category {
  id                String     @id @default(cuid())
  /// PHASE 1.1 — hierarchical self-relation: parentId is VarChar(30) to
  /// match the cuid ids; NULL = top-level category.
  parentId          String?    @db.VarChar(30)
  parent            Category?  @relation("CategoryTree", fields: [parentId], references: [id], onDelete: SetNull)
  children          Category[] @relation("CategoryTree")
  slug              String     @unique
  nameFa            String
  nameEn            String
  keywordsFa        Json? // string[] (Json — no scalar list columns in this project)
  priority          Int        @default(0)
  metaTitleFa       String?
  metaTitleEn       String?
  metaDescriptionFa String?
  metaDescriptionEn String?
  published         Boolean    @default(true)
  isPro             Boolean    @default(false)
  statusFa          String     @default("published")
  statusEn          String     @default("published")
  createdAt         DateTime   @default(now())
  updatedAt         DateTime   @updatedAt

  @@index([parentId])
  @@index([priority])
}
```

### Media
```prisma
model Media {
  id        String   @id @default(cuid())
  /// storage key (filename under the local uploads root / S3 object key)
  key       String   @unique
  /// public URL served for the asset (adapter-computed)
  url       String
  filename  String
  mime      String
  size      Int
  width     Int?
  height    Int?
  altFa     String?
  altEn     String?
  createdBy String?
  createdAt DateTime @default(now())

  @@index([createdAt])
}
```

## 5. Metadata & `<head>` Implementation
Root Metadata API uses hardcoded `https://byte.food`, title template, description, OpenGraph, Twitter and index/follow robots. Article metadata uses Persian title/excerpt and slug canonical; this snippet does not use the stored dedicated SEO fields.

### Root metadata (`src/app/layout.tsx`)
```tsx
export const metadata: Metadata = {
  metadataBase: new URL("https://byte.food"),
  title: {
    default: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
    template: "%s | BYTE",
  },
  description:
    "BYTE is a bilingual (Persian/English) food & beverage content platform with a genuinely retro digital soul. بایت؛ پلتفرم دوزبانهٔ فرهنگ غذای دیجیتال با روح رترو.",
  keywords: [
    "BYTE",
    "Digital Food Culture",
    "recipes",
    "bakery",
    "pizza",
    "bread",
    "بایت",
    "دستور پخت",
    "نان",
    "پیتزا",
    "فرهنگ غذای دیجیتال",
  ],
  applicationName: "BYTE",
  openGraph: {
    title: "BYTE — Digital Food Culture | دیجیتال فود کالچر",
    description:
      "A bilingual food platform from a parallel universe where 1990s digital culture became modern food culture.",
    url: "/",
    siteName: "BYTE",
    type: "website",
    locale: "fa_IR",
    alternateLocale: ["en_US"],
  },
  twitter: {
    card: "summary_large_image",
    title: "BYTE — Digital Food Culture",
    description:
      "A bilingual food platform with a retro digital soul. بایت؛ دیجیتال فود کالچر.",
    // image auto-injected by src/app/opengraph-image.tsx (file convention)
  },
  robots: { index: true, follow: true },
};
```

### Article metadata (`src/app/(site)/log/[slug]/page.tsx`)
```tsx
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) notFound(); // R4c-1: real 404 status
  return {
    title: article.title_fa,
    description: article.excerpt_fa,
    alternates: { canonical: `/log/${article.slug}` },
    openGraph: {
      title: `${article.title_fa} | BYTE`,
      description: article.excerpt_fa,
      url: `/log/${article.slug}`,
      images: [{ url: article.cover, alt: article.title_fa }],
    },
  };
}
```

## 6. Technical SEO Infrastructure
`src/app/robots.ts` generates robots.txt, disallowing `/api/`, `/me`, `/admin` and pointing to `https://byte.food/sitemap.xml`. `src/app/sitemap.ts` collects recipes, variations, articles, tags, products, playlists, worlds and calculators; most lastModified values are generation time (`new Date()`), playlists use updatedAt. Visibility and entitlement filters must be checked in repositories. Root and several dynamic `not-found.tsx` files exist; detail pages invoke `notFound()`, but response status for streamed and missing routes has not been measured. No app-level error.tsx/global-error.tsx found. `src/proxy.ts` redirects protected paths; guided modes and tools also redirect. No HTTPS/www canonicalization established from `next.config.ts`; production reverse proxy is unknown.

## 7. On-Page Semantics, Links & Media
Recipe family, article, product and about screens include h1, sometimes in alternative missing-content branches; rendered heading hierarchy was not exhaustively checked. Framework Link/anchors exist, and router.push is used in search, shortcuts and account actions: verify crawlable counterparts in DOM. `src/components/retro/image-frame.tsx` uses Next/Image for eligible local images and native lazy img for others; other components also use native images. Alt handling varies; no universal meaningful-alt enforcement or WebP conversion was established. `src/lib/seo/jsonld.ts` and page scripts emit structured data for recipes, articles, products, breadcrumbs, worlds, listings, creators, partners, club and tools. Validate actual generated schema and paid-content redaction separately.

## 8. Directory Tree
Directories shown to depth three; dependencies, build output and static assets excluded. Detailed pages are inventoried above.
```text
byte/
  src/
    src/app/
    src/app/(cook)/
    src/app/(cook)/recipes/
    src/app/(site)/
    src/app/(site)/about/
    src/app/(site)/account/
    src/app/(site)/cart/
    src/app/(site)/club/
    src/app/(site)/contact/
    src/app/(site)/creators/
    src/app/(site)/favorites/
    src/app/(site)/forgot-password/
    src/app/(site)/join/
    src/app/(site)/log/
    src/app/(site)/login/
    src/app/(site)/me/
    src/app/(site)/members/
    src/app/(site)/partners/
    src/app/(site)/payments/
    src/app/(site)/playlists/
    src/app/(site)/preview/
    src/app/(site)/recipes/
    src/app/(site)/register/
    src/app/(site)/reset-password/
    src/app/(site)/search/
    src/app/(site)/shop/
    src/app/(site)/tags/
    src/app/(site)/tools/
    src/app/(site)/verify-email/
    src/app/(site)/worlds/
    src/app/(site)/writers/
    src/app/admin/
    src/app/admin/(panel)/
    src/app/admin/login/
    src/app/admin/security/
    src/app/admin/setup/
    src/app/api/
    src/app/api/admin/
    src/app/api/analytics/
    src/app/api/auth/
    src/app/api/club/
    src/app/api/comments/
    src/app/api/health/
    src/app/api/me/
    src/app/api/partner/
    src/app/api/payments/
    src/app/api/tools/
    src/app/auth/
    src/app/auth/partner-redirect/
    src/app/partner/
    src/app/partner/(dash)/
    src/app/partner/apply/
    src/components/
    src/components/admin/
    src/components/analytics/
    src/components/auth/
    src/components/brand/
    src/components/builder/
    src/components/club/
    src/components/creator/
    src/components/editor/
    src/components/layout/
    src/components/motion/
    src/components/pixel/
    src/components/recipe/
    src/components/retro/
    src/components/search/
    src/components/system/
    src/components/ui/
    src/context/
    src/data/
    src/hooks/
    src/lib/
    src/lib/admin/
    src/lib/analytics/
    src/lib/cook/
    src/lib/design/
    src/lib/editor/
    src/lib/email/
    src/lib/import/
    src/lib/importers/
    src/lib/instagram/
    src/lib/payments/
    src/lib/referral/
    src/lib/repositories/
    src/lib/schemas/
    src/lib/seo/
    src/lib/storage/
    src/lib/tiers/
    src/lib/tools/
    src/lib/upload/
    src/lib/users/
    src/screens/
    src/types/
  prisma/
    prisma/data/
    prisma/migrations/
    prisma/migrations/0_init/
    prisma/migrations/20260908193954_add_product_seo_fields/
    prisma/migrations/20260908195525_add_author_attribution/
    prisma/migrations/20260909084820_add_user_is_active/
    prisma/migrations/20260909145834_expand_taxonomy_and_recipe_fields/
    prisma/migrations/20260909225352_unified_quantity_model/
    prisma/migrations/20260910100320_partner_foundation/
    prisma/migrations/20260910212313_tag_groups_and_rich_content/
    prisma/migrations/20260911101135_partner_review_meta/
    prisma/migrations/20260912161636_builder_content/
    prisma/migrations/20260913100000_data_repairs/
    prisma/migrations/20260913110000_drinks_vertical/
    prisma/migrations/20260913132212_ont1_master_ingredient/
    prisma/migrations/20260919184515_ont3b_nutrition_provenance/
    prisma/migrations/20261006100000_add_influencer_fields/
    prisma/migrations/20261006120000_add_analytics/
    prisma/migrations/20261006140000_add_verification/
    prisma/migrations/20261006160000_add_referral_system/
    prisma/migrations/20261006180000_add_activity_tiers/
    prisma/migrations/20261020120000_content_playlists/
    prisma/migrations/20261021100000_add_public_usernames/
    prisma/migrations/20261023100000_add_variation_difficulty/
    prisma/migrations/20261023110000_recipe_formula_visibility/
    prisma/migrations/20261023110000_variation_servings_secondary_verticals/
    prisma/migrations/20261023120000_drinks_blue_vertical/
    prisma/migrations/20261023130000_creator_capability/
    prisma/migrations/20261024110000_membership_tiers_checkout/
    prisma/migrations/20261024120000_article_club_sample/
    prisma/migrations/20261024130000_production_projects/
    prisma/migrations/20261024140000_variation_author_attribution/
    prisma/migrations/20261026120000_ingredient_measurement_facts/
    prisma/migrations/20261027120000_recipe_related_content/
    prisma/migrations/20261029120000_email_verification/
    prisma/migrations/20261029143000_admin_security_sessions/
    prisma/migrations/20261029153000_google_account_linking/
  scripts/
    scripts/lib/
  reports/
    reports/stage7-final-docx-check/
  package.json
  pnpm-lock.yaml
  next.config.ts
  prisma/schema.prisma
```

## Verification boundaries
This inventory does not establish production indexing, exact HTTP status, render completeness for every page, crawler access, live search behavior, heading hierarchy, or full CMS field support. Inspect `src/app`, `src/screens`, `src/lib/seo`, `src/data`, `src/proxy.ts`, `prisma/schema.prisma` and migrations before planning. No secrets or database records exported.
