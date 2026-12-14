/**
 * seo/jsonld.ts — THE single source of truth for Schema.org JSON-LD (SEO1a).
 *
 * PURE: no DB, no request context, no page wiring. Callers (later phases)
 * resolve display values at the repository choke point (G2) and hand them
 * to these builders; everything below is deterministic data → object.
 *
 * G3 — the input contract is a zod schema (validated + degraded honestly:
 * a malformed optional never throws, it just OMITS its key). G4 — grams
 * reuse the pinned `itemGrams` helper from @/data/shared; durations reuse
 * `minToIso` here (the only ISO-8601 duration writer in the codebase).
 * G5 — every string follows the requested lang; numerals stay ASCII.
 * G9/G10 — ontology slots are irrelevant here; ingredients arrive resolved.
 */
import { z } from "zod";
import { itemGrams } from "@/data/shared";
import { isUnitKey, UNITS } from "@/lib/units";

/* ------------------------------------------------------------------ */
/* Serialization (Rail 2 — JSON-LD XSS hardening)                      */
/* ------------------------------------------------------------------ */

/**
 * THE serializer for every <script type="application/ld+json"> block.
 *
 * JSON.stringify does NOT escape "<"/">" — an editor-controlled string
 * containing "</script>" would terminate the script block and inject
 * arbitrary HTML (stored XSS through any recipe/article title).
 * Escaping "<" → \u003C and ">" → \u003E (the canonical JSON idiom, and
 * exactly what JSON.parse reads back) makes a leading "</script>"
 * impossible while keeping the payload byte-identical after parsing.
 *
 * G1/G3 — the DATA is unchanged; only the serialization is hardened.
 */
export function serializeJsonLd(data: object): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003C")
    .replace(/>/g, "\\u003E");
}

/* ------------------------------------------------------------------ */
/* Durations (G4)                                                      */
/* ------------------------------------------------------------------ */

/** Minutes → ISO-8601 duration. 45 → "PT45M", 150 → "PT2H30M", 0 → "PT0M". */
export function minToIso(min: number): string {
  const total = Math.max(0, Math.floor(Number.isFinite(min) ? min : 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `PT${m}M`;
  return m === 0 ? `PT${h}H` : `PT${h}H${m}M`;
}

/* ------------------------------------------------------------------ */
/* Instruction hygiene                                                 */
/* ------------------------------------------------------------------ */

/**
 * Strip leading step/UI labels — "Step 3:", "گام ۳:", "مرحله 3 -",
 * "PRO TIP —", "نکته:" … — so recipeInstructions carry the DIRECT
 * instructional sentence only (Google's HowToStep hygiene). The separator
 * (colon/dot/dash) is REQUIRED after the label word, so legitimate openers
 * like "گام به گام…" survive untouched. Persian/Arabic digits accepted.
 */
const LABEL_PREFIX_RE =
  /^\s*(?:\*{1,2}\s*)?(?:step|stage|phase|tip|pro\s*tip|note|گام|مرحله|قدم|نکته(?:‏| )?حرفه‌ای|نکته|توجه)\s*(?:\d+|[۰-۹]+|[٠-٩]+)?\s*[:：.。.\-–—)\]]+\s*(?:\*{1,2}\s*)?/i;

export function stripInstruction(text: string): string {
  let out = text.trim();
  // a stray "1." / "۱-" list number before the label is also UI chrome
  out = out.replace(/^\s*(?:\d+|[۰-۹]+|[٠-٩]+)\s*[.):\-–—]\s*/, "");
  out = out.replace(LABEL_PREFIX_RE, "");
  return out.trim();
}

/* ------------------------------------------------------------------ */
/* Images (next/image optimizer URLs)                                  */
/* ------------------------------------------------------------------ */

/**
 * Google's Recipe rich results want at least one of each of these ratios,
 * ≥50,000 px. `w` is the optimizer width; `h` declares the intended crop
 * target (the 3:2/16:9 sources ship pre-cropped by the media pipeline).
 */
export const RECIPE_IMAGE_SPECS = [
  { ratio: "1:1", w: 720, h: 720 },
  { ratio: "4:3", w: 800, h: 600 },
  { ratio: "16:9", w: 1200, h: 675 },
] as const;

export const IMAGE_MIN_PIXELS = 50_000;

/** The optimizer only serves configured widths (next.config images). */
const OPTIMIZER_Q = 75;
/** Formats the optimizer refuses (SVG needs dangerouslyAllowSVG — off):
 *  those ride through as DIRECT absolute URLs instead. */
const DIRECT_ONLY_RE = /\.(svg)$/i;

function joinBase(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

export function recipeImageUrls(imageSrc: string | null | undefined, baseUrl: string): string[] {
  const base = joinBase(baseUrl);
  const raw = (imageSrc ?? "").trim();
  if (!raw) return [`${base}/opengraph-image`];
  const isRemote = /^https?:\/\//i.test(raw) && !raw.toLowerCase().startsWith(`${base.toLowerCase()}/`);
  const src = /^https?:\/\//i.test(raw) ? raw : `${base}/${raw.replace(/^\/+/, "")}`;
  // External remote URLs cannot pass through Next's optimizer without remotePatterns,
  // and SVGs are refused by default — emit direct URLs cleanly so schema images never 400.
  if (isRemote || DIRECT_ONLY_RE.test(src)) return [src];
  return RECIPE_IMAGE_SPECS.map(
    (s) => `${base}/_next/image?url=${encodeURIComponent(raw)}&w=${s.w}&q=${OPTIMIZER_Q}`,
  );
}

/* ------------------------------------------------------------------ */
/* Input contract (G3)                                                 */
/* ------------------------------------------------------------------ */

const NutritionLdSchema = z.object({
  calories: z.number().finite().nonnegative().nullish(),
  carbs_g: z.number().finite().nonnegative().nullish(),
  protein_g: z.number().finite().nonnegative().nullish(),
  fat_g: z.number().finite().nonnegative().nullish(),
});

const TagLdSchema = z.object({
  name_fa: z.string(),
  name_en: z.string(),
  /** facet axis (ONT1 §11): "heritage" tags feed recipeCuisine */
  group: z.string().nullish(),
});

const IngredientItemLdSchema = z.object({
  /** display pair for the ingredient (resolved by the caller at the repo) */
  name_fa: z.string(),
  name_en: z.string(),
  bakers_pct: z.number().finite(),
  unit: z.string().nullish(),
});

export const RecipeLdFamilySchema = z.object({
  slug: z.string().min(1),
  title_fa: z.string().min(1),
  title_en: z.string().min(1),
  description_fa: z.string().default(""),
  description_en: z.string().default(""),
  /** storage path ("/img/x.svg"), absolute URL, or empty (falls back to OG card) */
  image: z.string().nullish().default(""),
  /** optional canonical path override (used on single-variation /recipes/:slug pages) */
  pagePath: z.string().nullish(),
  authorName: z.string().nullish(),
  authorUsername: z.string().nullish(),
  authorSlug: z.string().nullish(),
  /** ISO strings — caller maps row.createdAt / row.updatedAt */
  datePublished: z.string().nullish(),
  dateModified: z.string().nullish(),
  prep_min: z.number().finite().nonnegative(),
  cook_min: z.number().finite().nonnegative(),
  rest_min: z.number().finite().nonnegative().nullish(),
  servings: z.number().finite().int().positive().nullish(),
  /** Vertical.nameEn — recipeCategory (resolved by the caller) */
  verticalNameEn: z.string().nullish(),
  tags: z.array(TagLdSchema).max(60).default([]),
  nutrition: NutritionLdSchema.nullish(),
});

export const RecipeLdVariationSchema = z.object({
  slug: z.string().min(1),
  name_fa: z.string().min(1),
  name_en: z.string().min(1),
  measure_mode: z.enum(["bakers", "standard", "ratio"]).optional(),
  formula: z.object({
    target: z.object({
      pieces: z.number().finite().nonnegative(),
      weight_per_piece_g: z.number().finite().nonnegative(),
    }),
    items: z.array(IngredientItemLdSchema).max(80).default([]),
  }),
  /** locked (gated) blocks are SKIPPED — crawlers never see placeholders */
  steps: z
    .array(z.object({ text_fa: z.string(), text_en: z.string(), locked: z.boolean().optional() }))
    .max(120)
    .default([]),
});

export type RecipeLdFamily = z.infer<typeof RecipeLdFamilySchema>;
export type RecipeLdVariation = z.infer<typeof RecipeLdVariationSchema>;
export type RecipeLdLang = "fa" | "en";

export interface RecipeRatingLd {
  ratingValue: number;
  ratingCount: number;
}

export interface RecipeJsonLdInput {
  family: RecipeLdFamily;
  variation: RecipeLdVariation;
  lang: RecipeLdLang;
  baseUrl: string;
  rating?: RecipeRatingLd | null;
}

/* ------------------------------------------------------------------ */
/* Builders                                                            */
/* ------------------------------------------------------------------ */

/** Loose output object — JSON.stringify's drop of undefined keeps it clean. */
export type JsonObject = Record<string, unknown>;

const t = (lang: RecipeLdLang, fa: string, en: string) => (lang === "fa" ? fa : en);

export function buildRecipeJsonLd({ family, variation, lang, baseUrl, rating }: RecipeJsonLdInput): JsonObject {
  const parsedFamily = RecipeLdFamilySchema.safeParse(family);
  const parsedVariation = RecipeLdVariationSchema.safeParse(variation);
  if (!parsedFamily.success || !parsedVariation.success) return {}; // never emit malformed LD

  const f = parsedFamily.data;
  const v = parsedVariation.data;
  const base = joinBase(baseUrl);
  const resolvedPath = f.pagePath?.trim()
    ? f.pagePath.startsWith("/") ? f.pagePath : `/${f.pagePath}`
    : `/recipes/${f.slug}/${v.slug}`;
  const pageUrl = `${base}${resolvedPath}`;

  // recipeYield: servings count when known, else the variation target string
  // (ASCII digits — JSON-LD is data; the mono/dir=G5 rule governs UI strings)
  const yieldText =
    f.servings != null
      ? t(lang, `${f.servings} پرس`, `${f.servings} servings`)
      : `${v.formula.target.pieces} × ${v.formula.target.weight_per_piece_g} g`;

  // cuisine: FIRST heritage-group tag (English canonical), else OMIT
  const cuisineTag = f.tags.find((tg) => tg.group === "heritage");
  const cuisine = cuisineTag?.name_en ?? undefined;
  // category: resolved vertical English name, else OMIT
  const category = f.verticalNameEn?.trim() || undefined;

  // keywords: tag names in the page language — minus the cuisine tag ITSELF
  // (its other-language name still matches the chosen cuisine) and any tag
  // whose English name equals the category.
  const dropEn = new Set(
    [category, cuisine].filter((x): x is string => !!x).map((x) => x.trim().toLowerCase()),
  );
  const keywords = f.tags
    .filter((tg) => tg !== cuisineTag && !dropEn.has(tg.name_en.trim().toLowerCase()))
    .map((tg) => (lang === "fa" ? tg.name_fa : tg.name_en))
    .join(", ");

  const recipeIngredient = v.formula.items.map((it) => {
    const name = lang === "fa" ? it.name_fa : it.name_en;
    if (v.measure_mode === "standard") {
      const unitKey = it.unit ?? "g";
      const unitLabel = lang === "fa" && isUnitKey(unitKey) ? UNITS[unitKey].fa : unitKey;
      const qty = Number.isInteger(it.bakers_pct) ? it.bakers_pct : Number(it.bakers_pct.toFixed(2));
      return `${qty} ${unitLabel} ${name}`;
    }
    if (v.measure_mode === "ratio") {
      const rawUnit = it.unit ?? (lang === "fa" ? "part" : "parts");
      const unitLabel = lang === "fa" && isUnitKey(rawUnit) ? UNITS[rawUnit].fa : rawUnit;
      const qty = Number.isInteger(it.bakers_pct) ? it.bakers_pct : Number(it.bakers_pct.toFixed(2));
      return `${qty} ${unitLabel} ${name}`;
    }
    const grams = itemGrams(
      { target: v.formula.target, items: v.formula.items.map((i) => ({ ingredient: "", bakers_pct: i.bakers_pct })) },
      it.bakers_pct,
    );
    return `${grams.toFixed(0)} g ${name}`;
  });

  const steps = v.steps.filter((s) => !s.locked);
  const recipeInstructions: JsonObject[] =
    steps.length > 0
      ? [
          {
            "@type": "HowToSection",
            name: t(lang, "روش تهیه", "Method"),
            itemListElement: steps.map((s, i) => ({
              "@type": "HowToStep",
              position: i + 1,
              text: stripInstruction(lang === "fa" ? s.text_fa : s.text_en),
            })),
          },
        ]
      : [];

  const nutrition = f.nutrition
    ? {
        "@type": "NutritionInformation",
        ...(f.servings != null && f.nutrition.calories != null ? { calories: `${f.nutrition.calories} kcal` } : {}),
        ...(f.nutrition.carbs_g != null ? { carbohydrateContent: `${f.nutrition.carbs_g} g` } : {}),
        ...(f.nutrition.protein_g != null ? { proteinContent: `${f.nutrition.protein_g} g` } : {}),
        ...(f.nutrition.fat_g != null ? { fatContent: `${f.nutrition.fat_g} g` } : {}),
      }
    : undefined;

  const totalMin = f.prep_min + f.cook_min + (f.rest_min ?? 0);

  const aggregateRating =
    rating &&
    Number.isFinite(rating.ratingValue) &&
    Number.isFinite(rating.ratingCount) &&
    rating.ratingCount > 0 &&
    rating.ratingValue >= 1 &&
    rating.ratingValue <= 5
      ? {
          "@type": "AggregateRating",
          ratingValue: Number(rating.ratingValue.toFixed(1)),
          ratingCount: Math.floor(rating.ratingCount),
          bestRating: 5,
          worstRating: 1,
        }
      : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    "@id": `${pageUrl}#recipe`,
    url: pageUrl,
    name: lang === "fa" ? f.title_fa : f.title_en,
    description: (lang === "fa" ? f.description_fa : f.description_en) || undefined,
    inLanguage: lang,
    image: recipeImageUrls(f.image, base),
    author: f.authorName?.trim()
      ? {
          "@type": "Person",
          name: f.authorUsername ? `@${f.authorUsername}` : f.authorName.trim(),
          ...(f.authorSlug ? { url: `${base}/writers/${f.authorSlug}` } : f.authorUsername ? { url: `${base}/members/${encodeURIComponent(f.authorUsername)}` } : {}),
        }
      : { "@type": "Organization", name: "BYTE", url: base },
    datePublished: f.datePublished ?? undefined,
    dateModified: f.dateModified ?? undefined,
    prepTime: minToIso(f.prep_min),
    cookTime: minToIso(f.cook_min),
    totalTime: minToIso(totalMin),
    recipeYield: yieldText,
    ...(category ? { recipeCategory: category } : {}),
    ...(cuisine ? { recipeCuisine: cuisine } : {}),
    ...(keywords ? { keywords } : {}),
    ...(nutrition && Object.keys(nutrition).length > 1 ? { nutrition } : {}),
    ...(aggregateRating ? { aggregateRating } : {}),
    recipeIngredient,
    recipeInstructions,
  };
}

export interface BreadcrumbItemLd {
  name: string;
  /** relative ("/recipes") or absolute URL */
  url: string;
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItemLd[], baseUrl = ""): JsonObject {
  const base = joinBase(baseUrl);
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items
      .filter((i) => i.name.trim() && i.url.trim())
      .map((i, idx) => ({
        "@type": "ListItem",
        position: idx + 1, // positions are ALWAYS 1..n dense after pruning
        name: i.name.trim(),
        item: /^https?:/.test(i.url) ? i.url : `${base}${i.url.startsWith("/") ? "" : "/"}${i.url}`,
      })),
  };
}

/* ------------------------------------------------------------------ */
/* Article + FAQ (SEO1b)                                               */
/* ------------------------------------------------------------------ */

export const ArticleLdSchema = z.object({
  slug: z.string().min(1),
  title_fa: z.string().min(1),
  title_en: z.string().min(1),
  excerpt_fa: z.string().default(""),
  excerpt_en: z.string().default(""),
  /** storage path or absolute URL; null/absent → no image key */
  cover: z.string().nullish(),
  /** ISO — caller maps row.publishDate / row.updatedAt */
  datePublished: z.string().min(1),
  dateModified: z.string().nullish(),
  /** public author projection (name always present, title/slug optional) */
  author: z
    .object({ name: z.string().min(1), title: z.string().nullish(), slug: z.string().min(1).nullish(), username: z.string().nullish() })
    .nullish(),
  tags: z.array(z.object({ name_fa: z.string(), name_en: z.string() })).max(60).default([]),
});

export type ArticleLd = z.infer<typeof ArticleLdSchema>;

export interface ArticleJsonLdInput {
  article: ArticleLd;
  lang: RecipeLdLang;
  baseUrl: string;
}

export function buildArticleJsonLd({ article, lang, baseUrl }: ArticleJsonLdInput): JsonObject {
  const parsed = ArticleLdSchema.safeParse(article);
  if (!parsed.success) return {}; // never emit malformed LD

  const a = parsed.data;
  const base = joinBase(baseUrl);
  const pageUrl = `${base}/log/${a.slug}`;
  const keywords = a.tags.map((tg) => (lang === "fa" ? tg.name_fa : tg.name_en)).join(", ");

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${pageUrl}#article`,
    url: pageUrl,
    headline: lang === "fa" ? a.title_fa : a.title_en,
    description: (lang === "fa" ? a.excerpt_fa : a.excerpt_en) || undefined,
    inLanguage: lang,
    ...(a.cover?.trim() ? { image: recipeImageUrls(a.cover.trim(), base) } : {}),
    datePublished: a.datePublished,
    dateModified: a.dateModified ?? a.datePublished,
    author: a.author
      ? {
          "@type": "Person",
          name: a.author.username ? `@${a.author.username}` : a.author.name,
          ...(a.author.title?.trim() ? { jobTitle: a.author.title.trim() } : {}),
          ...(a.author.slug
            ? { url: `${base}/writers/${a.author.slug}` }
            : a.author.username ? { url: `${base}/members/${encodeURIComponent(a.author.username)}` } : {}),
        }
      : { "@type": "Organization", name: "BYTE" },
    publisher: { "@type": "Organization", name: "BYTE", url: base },
    ...(keywords ? { keywords } : {}),
    mainEntityOfPage: { "@type": "WebPage", "@id": pageUrl },
  };
}

const FaqRowLdSchema = z.object({
  q_fa: z.string(),
  q_en: z.string(),
  a_fa: z.string(),
  a_en: z.string(),
});

/**
 * FAQPage from bilingual FAQ rows — the page LANGUAGE wins per pair, the
 * other locale is the fallback (a row empty in both is dropped). Returns
 * null when nothing survives: the page then emits NO FAQ script at all
 * (honesty rule: never a hollow container).
 */
export function buildFaqJsonLd(
  rows: unknown,
  lang: RecipeLdLang,
): JsonObject | null {
  const parsed = z.array(FaqRowLdSchema).max(60).safeParse(rows ?? []);
  if (!parsed.success) return null;
  type FaqEntity = {
    "@type": string;
    name: string;
    acceptedAnswer: { "@type": string; text: string };
  };
  const mainEntity = parsed.data
    .map((r) => {
      const name = (lang === "fa" ? r.q_fa || r.q_en : r.q_en || r.q_fa).trim();
      const text = (lang === "fa" ? r.a_fa || r.a_en : r.a_en || r.a_fa).trim();
      return name && text
        ? { "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } }
        : null;
    })
    .filter((x): x is FaqEntity => x !== null);
  if (mainEntity.length === 0) return null;
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity };
}

/* ------------------------------------------------------------------ */
/* ItemList + WebSite (SEO1c)                                          */
/* ------------------------------------------------------------------ */

export interface ItemListItemLd {
  name: string;
  /** relative ("/recipes/x") or absolute URL */
  url: string;
  /** optional card image — storage path or absolute URL */
  image?: string | null;
  /** explicit 1-based position; defaults to the dense index */
  position?: number;
}

export function absoluteUrl(value: string, baseUrl: string): string {
  if (/^https?:/i.test(value)) return value;
  return `${joinBase(baseUrl)}${value.startsWith("/") ? "" : "/"}${value}`;
}

/**
 * ItemList for collection pages (/recipes [optionally filtered], /log, home
 * featured). Empty collections return null — a hollow ItemList is noise,
 * never data (honesty rule, same as FAQPage).
 */
export function buildItemListJsonLd(
  items: ItemListItemLd[],
  baseUrl = "",
  opts?: { name?: string },
): JsonObject | null {
  const elements = items
    .filter((i) => i.name.trim() && i.url.trim())
    .map((i, idx) => ({
      "@type": "ListItem",
      position: i.position ?? idx + 1,
      name: i.name.trim(),
      url: absoluteUrl(i.url, baseUrl),
      ...(i.image?.trim() ? { image: absoluteUrl(i.image.trim(), baseUrl) } : {}),
    }));
  if (elements.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    ...(opts?.name?.trim() ? { name: opts.name.trim() } : {}),
    numberOfItems: elements.length,
    itemListElement: elements,
  };
}

/**
 * Organization identity for site-wide Knowledge Graph alignment.
 */
export function buildOrganizationJsonLd(baseUrl: string): JsonObject {
  const base = joinBase(baseUrl);
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${base}/#organization`,
    name: "BYTE",
    alternateName: "بایت — فرهنگ آشپزی و غذای مدرن",
    url: base,
    logo: {
      "@type": "ImageObject",
      url: `${base}/brand/byte-icon-512.png`,
      width: 512,
      height: 512,
    },
  };
}

/**
 * WebSite + SearchAction for sitelinks search boxes — the site-wide
 * declaration (emitted once by <PublicShell>). `lang` picks the
 * alternateName locale; the search target is always the real /search route.
 */
export function buildWebSiteJsonLd(baseUrl: string, lang: RecipeLdLang = "fa"): JsonObject {
  const base = joinBase(baseUrl);
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${base}/#website`,
    name: "BYTE",
    alternateName: lang === "fa" ? "فرهنگ آشپزی و غذای مدرن" : "Byte Digital Food Culture",
    url: base,
    inLanguage: ["fa", "en"],
    publisher: { "@id": `${base}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${base}/search?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildWebApplicationJsonLd(input: {
  name: string;
  alternateName?: string;
  description: string;
  url: string;
  baseUrl: string;
  isFree?: boolean;
}): JsonObject {
  const base = joinBase(input.baseUrl);
  const fullUrl = absoluteUrl(input.url, base);
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${fullUrl}#app`,
    name: input.name,
    ...(input.alternateName?.trim() ? { alternateName: input.alternateName.trim() } : {}),
    description: input.description,
    url: fullUrl,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Any",
    isAccessibleForFree: input.isFree !== false,
    inLanguage: ["fa", "en"],
    publisher: { "@id": `${base}/#organization` },
  };
}

export function buildWebPageJsonLd(input: {
  type?: "WebPage" | "AboutPage" | "ContactPage" | "CollectionPage";
  name: string;
  description: string;
  url: string;
  baseUrl: string;
  mainEntity?: JsonObject | null;
}): JsonObject {
  const base = joinBase(input.baseUrl);
  const fullUrl = absoluteUrl(input.url, base);
  return {
    "@context": "https://schema.org",
    "@type": input.type ?? "WebPage",
    "@id": `${fullUrl}#webpage`,
    name: input.name,
    description: input.description,
    url: fullUrl,
    inLanguage: ["fa", "en"],
    isPartOf: { "@id": `${base}/#website` },
    ...(input.mainEntity ? { mainEntity: input.mainEntity } : {}),
  };
}
