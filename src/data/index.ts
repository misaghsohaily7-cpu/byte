import { db } from "@/lib/db";
import { canonicalVerticalColor } from "@/lib/vertical-colors";
import { projectVerticalSubtitle } from "@/lib/schemas/ingredient";
import { parseEditorialProfile } from "@/lib/schemas/editorial-profile";
import { resolveViewer } from "@/lib/membership";
import { projectArticleForAccess, projectRecipeForAccess } from "@/lib/recipe-visibility";
import { formatProductPrice } from "@/lib/product-pricing";
import { isProductAvailable } from "@/lib/product-availability";
import type { ContentAccessLevel } from "@/data/types";
import type { ArticleLd, RecipeLdFamily, RecipeLdVariation } from "@/lib/seo/jsonld";
import type { Prisma } from "@prisma/client";
import {
  BrewParamsSchema,
  CareBlocksSchema,
  EquipmentRowSchema,
  FaqRowSchema,
  NutritionRowSchema,
  ScheduleRowSchema,
  ServeParamsSchema,
  SubstitutionRowSchema,
  TempGuideRowSchema,
  TakeawayRowSchema,
  TipRowSchema,
  TroubleshootRowSchema,
  brewParamsUsable,
  careBlocksUsable,
  equipmentRowUsable,
  faqRowUsable,
  mapBrewParams,
  mapCareBlocks,
  mapEquipmentRow,
  mapFaqRow,
  mapNutritionRow,
  mapScheduleRow,
  mapServeParams,
  mapSubstitutionRow,
  mapTakeawayRow,
  mapTempGuideRow,
  mapTipRow,
  mapTroubleshootRow,
  nutritionRowUsable,
  scheduleRowUsable,
  sanitizeGuidedSteps,
  sanitizeBakingProfile,
  serveParamsUsable,
  substitutionRowUsable,
  takeawayRowUsable,
  tempGuideRowUsable,
  tipRowUsable,
  troubleshootRowUsable,
} from "@/lib/schemas/content-json";
import type {
  Article,
  ArticleBlock,
  BrewParams,
  CareBlocks,
  ContentPlaylist,
  Difficulty,
  EquipmentRow,
  FaqRow,
  Formula,
  FormulaItem,
  Ingredient,
  NutritionRow,
  Product,
  ProductVariant,
  PublicAuthor,
  RecipeCardSummary,
  RecipeFamily,
  ScheduleRow,
  ServeParams,
  SubstitutionRow,
  TakeawayRow,
  Tag,
  TempGuideRow,
  TipRow,
  TroubleshootRow,
  Variation,
  Vertical,
} from "./types";
import { normalizeFa, resolveVerticalName } from "./shared";
import { catalogRecipe } from "./catalog-snapshot";
import { effectiveServings } from "@/lib/recipe-portions";
import { getRecipeNutrition } from "@/lib/repositories/nutrition";

/**
 * BYTE data layer - SERVER half (R3-M Step 3: CONTENT -> POSTGRESQL).
 *
 * Every content getter now reads PostgreSQL (Neon) through Prisma and maps
 * rows 1:1 onto the EXACT shapes in ./types.ts (snake_case JSON-era fields,
 * JSON-file ordering, optional-key parity) - so the UI is byte-identical.
 *
 * Module layout (contract: same function names as the JSON era):
 *   "@/data"         - THIS module: async Postgres getters (server-only)
 *   "@/data/client"  - same-name sync getters over the layout-level
 *                      content snapshot (browser)
 *   "./shared"       - pure helpers + static registries (both sides)
 *
 * Ordering contract (restores JSON-file order after the seed):
 *   registries + recipes/variations/articles/products -> createdAt asc
 *   (cuid id asc as tiebreak; the seed inserted rows in JSON order)
 *   formula items -> `order` column (JSON array index)
 *   recipe/article/product tag chips -> relation createdAt asc
 *
 * Search index construction lives in the pure content reader and is used by
 * server routes where full article text should stay out of the browser bundle.
 */

export * from "./shared";

/* ------------------------------------------------------------------ */
/* Prisma row shapes + mappers (Prisma camelCase -> JSON snake_case)   */
/* ------------------------------------------------------------------ */

/**
 * PHASE 3A — public-safe partner include (name + slug only; commission/
 * IBAN/status never leave the server on content rows).
 */
const PARTNER_PUBLIC_INCLUDE = {
  partner: { select: { businessName: true, slug: true, status: true } },
};

/**
 * PHASE 3A — the public-content moderation filter: only approved rows, and
 * partner-owned rows only while the partner itself is approved. BYTE-owned
 * content (partnerId = null, approvalStatus defaults "approved") passes
 * unchanged — zero behavior change for the editorial catalog.
 */
const PUBLIC_APPROVAL = {
  approvalStatus: "approved" as string,
  OR: [{ partnerId: null }, { partner: { status: "approved" } } as const],
};

const PUBLIC_RECIPE_HAS_VARIATION = { variations: { some: { published: true } } };

/** Full product include (ordered tags + active public variants + partner projection) — one shape. */
const FULL_PRODUCT_INCLUDE = {
  tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  variants: {
    where: {
      published: true,
      isPro: false,
      statusFa: "published",
      statusEn: "published",
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      nameFa: true,
      nameEn: true,
      sku: true,
      priceAmountToman: true,
      stockQuantity: true,
      reservedQuantity: true,
    },
  },
  ...PARTNER_PUBLIC_INCLUDE,
} satisfies Prisma.ProductInclude;

type FullRecipe = Prisma.RecipeGetPayload<{ include: typeof FULL_RECIPE_INCLUDE }>;
const FULL_VARIATION_INCLUDE = {
  items: { orderBy: { order: "asc" } },
  author: { select: { name: true, username: true, title: true, avatar: true, slug: true } },
} satisfies Prisma.RecipeVariationInclude;
type FullVariation = Prisma.RecipeVariationGetPayload<{ include: typeof FULL_VARIATION_INCLUDE }>;
type FullArticle = Prisma.ArticleGetPayload<{
  include: {
    tags: true;
    author: { select: { name: true; username: true; title: true; avatar: true; slug: true } };
  };
}>;
type FullProduct = Prisma.ProductGetPayload<{ include: typeof FULL_PRODUCT_INCLUDE }>;

const ISO_DAY = (d: Date) => d.toISOString().slice(0, 10);

/** C1 — shared author include for every article query (public-safe fields only). */
const AUTHOR_INCLUDE = {
  author: { select: { name: true, username: true, title: true, avatar: true, slug: true } },
} satisfies Prisma.ArticleInclude;

/**
 * C1 AUTHOR ATTRIBUTION — public-safe projection. Present ONLY when the
 * user has a public profile slug (unpublished authors never reach the
 * browser); name falls back to the email local-part when unset.
 */
function mapAuthor(
  author:
    | {
        name: string | null;
        username: string | null;
        title: string | null;
        avatar: string | null;
        slug: string | null;
      }
    | null
    | undefined,
): PublicAuthor | undefined {
  if (!author || (!author.slug && !author.username)) return undefined;
  return {
    name: author.name?.trim() || (author.username ? `@${author.username}` : "BYTE"),
    title: author.title,
    avatar: author.avatar,
    slug: author.slug,
    username: author.username,
  };
}

function mapTag(t: { id: string; slug: string; nameFa: string; nameEn: string; group?: string | null }): Tag {
  return { id: t.id, slug: t.slug, name_fa: t.nameFa, name_en: t.nameEn, group: t.group ?? null };
}

function mapVertical(v: {
  id: string;
  nameFa: string;
  nameEn: string;
  color: string;
  taglineFa: string;
  taglineEn: string;
  subtitleFa?: string | null;
  subtitleEn?: string | null;
}): Vertical {
  return {
    id: v.id,
    name_fa: resolveVerticalName(v.id, v.nameFa, v.nameEn, "fa"),
    name_en: resolveVerticalName(v.id, v.nameFa, v.nameEn, "en"),
    color: canonicalVerticalColor(v.id, v.color),
    tagline_fa: v.taglineFa,
    tagline_en: v.taglineEn,
    // ONT1 — the ONLY new public-exposed ingredient-axis field (G9/G3):
    // subtitles ride the public flight; ingredient ontology fields never do.
    ...projectVerticalSubtitle(v),
  };
}

function mapIngredient(g: {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  densityGperMl?: number | null;
  cupWeightG?: number | null;
  pieceWeightG?: number | null;
}): Ingredient {
  return {
    id: g.id,
    name_fa: g.nameFa,
    name_en: g.nameEn,
    type: g.type as Ingredient["type"],
    density_g_per_ml: g.densityGperMl ?? null,
    cup_weight_g: g.cupWeightG ?? null,
    piece_weight_g: g.pieceWeightG ?? null,
  };
}

function mapItem(it: {
  ingredientId: string;
  bakersPct: number;
  isFlour: boolean;
  isWater: boolean;
  unit: string;
}): FormulaItem {
  const out: FormulaItem = { ingredient: it.ingredientId, bakers_pct: it.bakersPct, unit: it.unit || "g" };
  if (it.isFlour) out.is_flour = true;
  if (it.isWater) out.is_water = true;
  return out;
}

function mapVariation(v: FullVariation, includeProNotes = false): Variation {
  const author = mapAuthor(v.author);
  const out: Variation = {
    id: v.id,
    access_level: (v.accessLevel === "club" || v.accessLevel === "pro" ? v.accessLevel : "public"),
    slug: v.slug,
    name_fa: v.nameFa,
    name_en: v.nameEn,
    formula: {
      target: {
        pieces: v.targetPieces,
        weight_per_piece_g: v.targetWeightPerPieceG,
      },
      items: v.items.map(mapItem),
    },
    fermentation: {
      time_h: v.fermentHours,
      temp_c: v.fermentTempC,
      type: v.fermentType,
    },
    steps: sanitizeGuidedSteps(v.steps),
    source: v.source,
    ...(v.videoUrl ? { video_url: v.videoUrl } : {}),
    related_article_ids: (v.relatedArticleIds as string[] | null) ?? [],
    related_product_ids: (v.relatedProductIds as string[] | null) ?? [],
    related_tool_ids: (v.relatedToolIds as string[] | null) ?? [],
    ...(author ? { author } : {}),
    ...(v.servings != null ? { servings: v.servings } : {}),
  };
  if (["easy", "medium", "advanced", "professional"].includes(v.difficulty ?? "")) {
    out.difficulty = v.difficulty as Difficulty;
  }
  // R5b Phase 3: pro notes leave the DB only for unlocked viewers AND
  // only while gating is ON — gating OFF reproduces today's exact shape.
  if (includeProNotes) {
    out.pro_notes = { fa: v.proNotesFa ?? null, en: v.proNotesEn ?? null };
  }
  // The public contract always carries the mode, including legacy bakers
  // rows, so consumers never infer standard mode from a missing field.
  out.measure_mode =
    v.measureMode === "standard" || v.measureMode === "ratio" ? v.measureMode : "bakers";
  if (out.measure_mode === "ratio") out.ratio_label = v.ratioLabel ?? null;
  const bakingProfile = sanitizeBakingProfile(v.bakingProfileJson);
  if (bakingProfile) out.baking_profile = bakingProfile;
  return out;
}


/* PHASE 1.3 — public sanitizers for the recipe JSON columns. Malformed or
   empty editorial data never reaches the browser. H2: every sanitizer now
   safeParses each stored row against THE registry schema
   (src/lib/schemas/content-json.ts) and maps through the shared helpers —
   garbage rows dropped, half-filled bilingual rows kept with "" fallback,
   empty arrays → undefined. Byte-identical with the pre-H2 behavior.
   (Exported for the H2 byte-identity probe route + future unit tests.) */

export function sanitizeNutrition(raw: unknown): NutritionRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): NutritionRow[] => {
    const parsed = NutritionRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapNutritionRow(parsed.data);
    return nutritionRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

export function sanitizeEquipment(raw: unknown): EquipmentRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): EquipmentRow[] => {
    const parsed = EquipmentRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapEquipmentRow(parsed.data);
    return equipmentRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

export function sanitizeTips(raw: unknown): TipRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): TipRow[] => {
    const parsed = TipRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapTipRow(parsed.data);
    return tipRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

/* T1 — sanitizers for the rich-content columns (same contract: malformed
   or fully-empty editorial data never reaches the browser). */

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const optStr = (v: unknown): string | undefined => {
  const s = str(v);
  return s ? s : undefined;
};

export function sanitizeFaq(raw: unknown): FaqRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): FaqRow[] => {
    const parsed = FaqRowSchema.safeParse(e);
    if (!parsed.success) return []; // garbage row / no question in either locale
    const row = mapFaqRow(parsed.data);
    return faqRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

export function sanitizeSchedule(raw: unknown): ScheduleRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): ScheduleRow[] => {
    const parsed = ScheduleRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapScheduleRow(parsed.data);
    return scheduleRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

export function sanitizeCare(raw: unknown): CareBlocks | undefined {
  const parsed = CareBlocksSchema.safeParse(raw);
  if (!parsed.success) return undefined; // non-object / malformed cells
  const care = mapCareBlocks(parsed.data);
  return careBlocksUsable(care) ? care : undefined;
}

export function sanitizeTakeaways(raw: unknown): TakeawayRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): TakeawayRow[] => {
    const parsed = TakeawayRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapTakeawayRow(parsed.data);
    return takeawayRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

/* R1/P3 — vertical-builder sanitizers (same contract: garbage dropped,
   fully-empty sections disappear so the public render hides them). */

export function sanitizeTroubleshoot(raw: unknown): TroubleshootRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): TroubleshootRow[] => {
    const parsed = TroubleshootRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapTroubleshootRow(parsed.data);
    return troubleshootRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

export function sanitizeTempGuide(raw: unknown): TempGuideRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): TempGuideRow[] => {
    const parsed = TempGuideRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapTempGuideRow(parsed.data);
    return tempGuideRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

export function sanitizeSubstitutions(raw: unknown): SubstitutionRow[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.flatMap((e): SubstitutionRow[] => {
    const parsed = SubstitutionRowSchema.safeParse(e);
    if (!parsed.success) return [];
    const row = mapSubstitutionRow(parsed.data);
    return substitutionRowUsable(row) ? [row] : [];
  });
  return rows.length ? rows : undefined;
}

export function sanitizeBrewParams(raw: unknown): BrewParams | undefined {
  const parsed = BrewParamsSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const p = mapBrewParams(parsed.data);
  return brewParamsUsable(p) ? p : undefined;
}

export function sanitizeServeParams(raw: unknown): ServeParams | undefined {
  const parsed = ServeParamsSchema.safeParse(raw);
  if (!parsed.success) return undefined;
  const p = mapServeParams(parsed.data);
  return serveParamsUsable(p) ? p : undefined;
}

function mapRecipe(row: FullRecipe, includeProNotes = false): RecipeFamily {
  const lastUpdated = Math.max(
    row.updatedAt.getTime(),
    ...row.variations.map((variation) => variation.updatedAt.getTime()),
  );
  return {
    id: row.id,
    slug: row.slug,
    access_level: row.accessLevel === "club" || row.accessLevel === "pro" ? row.accessLevel : "public",
    updated_at: new Date(lastUpdated).toISOString(),
    title_fa: row.titleFa,
    title_en: row.titleEn,
    vertical: row.verticalId,
    secondary_verticals: row.secondaryVerticals.map((vertical) => vertical.id),
    category: row.category ?? "",
    difficulty: row.difficulty as Difficulty,
    prep_min: row.prepMin,
    cook_min: row.cookMin,
    description_fa: row.descriptionFa,
    description_en: row.descriptionEn,
    story_fa: row.storyFa as unknown as string[],
    story_en: row.storyEn as unknown as string[],
    image: row.image,
    // The ordered many-to-many relation is the canonical backend source;
    // tagSlugs is only a legacy cache and can contain stale, unlinked slugs.
    tags: row.tags.map((tag) => tag.slug),
    show_formula_calculator: row.showFormulaCalculator,
    featured: row.featured ? true : undefined,
    // PHASE 1.3 — extended fields (absent when the recipe has none)
    servings: row.servings > 0 ? row.servings : 4,
    nutrition: sanitizeNutrition(row.nutritionJson),
    equipment: sanitizeEquipment(row.equipmentJson),
    tips: sanitizeTips(row.tipsJson),
    // T1 — rich content (absent when empty → byte-identical legacy renders)
    ...(row.restMin != null ? { rest_min: row.restMin } : {}),
    ...(row.videoUrl ? { video_url: row.videoUrl } : {}),
    ...(optStr(row.whyWorksFa) ? { why_works_fa: optStr(row.whyWorksFa) } : {}),
    ...(optStr(row.whyWorksEn) ? { why_works_en: optStr(row.whyWorksEn) } : {}),
    ...(optStr(row.safetyFa) ? { safety_fa: optStr(row.safetyFa) } : {}),
    ...(optStr(row.safetyEn) ? { safety_en: optStr(row.safetyEn) } : {}),
    care: sanitizeCare(row.careJson),
    schedule: sanitizeSchedule(row.scheduleJson),
    faq: sanitizeFaq(row.faqJson),
    // R1/P3 — vertical builders (undefined keys when empty → legacy shape)
    troubleshooting: sanitizeTroubleshoot(row.troubleshootingJson),
    temp_guide: sanitizeTempGuide(row.tempGuideJson),
    substitutions: sanitizeSubstitutions(row.substitutionsJson),
    brew_params: sanitizeBrewParams(row.brewParamsJson),
    serve_params: sanitizeServeParams(row.serveParamsJson),
    variations: row.variations.map((v) => mapVariation(v, includeProNotes)),
    related_recipe_ids: row.relatedRecipeIds as unknown as string[],
    related_article_ids: row.relatedArticleIds as unknown as string[],
    related_product_ids: row.relatedProductIds as unknown as string[],
    related_tool_ids: (row.relatedToolIds as string[] | null) ?? [],
    ...(optStr(row.metaTitleFa) ? { meta_title_fa: optStr(row.metaTitleFa) } : {}),
    ...(optStr(row.metaTitleEn) ? { meta_title_en: optStr(row.metaTitleEn) } : {}),
    ...(optStr(row.metaDescriptionFa) ? { meta_description_fa: optStr(row.metaDescriptionFa) } : {}),
    ...(optStr(row.metaDescriptionEn) ? { meta_description_en: optStr(row.metaDescriptionEn) } : {}),
    // PHASE 3A — partner attribution (absent for BYTE-owned editorial)
    ...(row.partner ? { partner: { name: row.partner.businessName, slug: row.partner.slug } } : {}),
  };
}

/**
 * BODY BLOCKS (R4c-2) — normalize legacy string[] rows AND tag-of-union
 * blocks into ArticleBlock[]; garbage entries are dropped (never crash a
 * public render over editorial data).
 */
function normalizeBodyBlocks(raw: unknown): ArticleBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): ArticleBlock[] => {
    if (typeof entry === "string") {
      return entry.trim() ? [{ type: "paragraph", text: entry }] : [];
    }
    if (entry && typeof entry === "object") {
      const b = entry as Record<string, unknown>;
      if (b.type === "image" && typeof b.src === "string" && b.src.trim()) {
        return [{
          type: "image",
          src: b.src,
          ...(typeof b.alt_fa === "string" ? { alt_fa: b.alt_fa } : {}),
          ...(typeof b.alt_en === "string" ? { alt_en: b.alt_en } : {}),
        }];
      }
      if (b.type === "video" && typeof b.url === "string" && b.url.trim()) {
        return [{
          type: "video",
          url: b.url.trim(),
          ...(typeof b.caption_fa === "string" ? { caption_fa: b.caption_fa } : {}),
          ...(typeof b.caption_en === "string" ? { caption_en: b.caption_en } : {}),
        }];
      }
      if (typeof b.text === "string" && b.text.trim()) {
        return [{ type: "paragraph", text: b.text }];
      }
    }
    return [];
  });
}

function readingMinutesForBlocks(blocks: ArticleBlock[], lang: "fa" | "en"): number {
  const words = blocks.flatMap((block) => {
    if (block.type === "paragraph") return [block.text];
    if (block.type === "video") return [lang === "fa" ? block.caption_fa ?? "" : block.caption_en ?? ""];
    return [lang === "fa" ? block.alt_fa ?? "" : block.alt_en ?? ""];
  }).join(" ").split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

function mapArticle(row: FullArticle | CatalogArticleRow): Article {
  const bodyFa = "bodyFa" in row ? normalizeBodyBlocks(row.bodyFa) : [];
  const bodyEn = "bodyEn" in row ? normalizeBodyBlocks(row.bodyEn) : [];
  return {
    id: row.id,
    access_level: row.accessLevel === "club" || row.accessLevel === "pro" ? row.accessLevel : "public",
    is_sample: row.isSample,
    slug: row.slug,
    title_fa: row.titleFa,
    title_en: row.titleEn,
    excerpt_fa: row.excerptFa,
    excerpt_en: row.excerptEn,
    body_fa: bodyFa,
    body_en: bodyEn,
    cover: row.cover,
    vertical: row.verticalId,
    tags: (row.tagSlugs as unknown as string[] | null) ?? row.tags.map((t) => t.slug),
    related_recipe_ids: row.relatedRecipeIds as unknown as string[],
    related_article_ids: row.relatedArticleIds as unknown as string[],
    related_product_ids: row.relatedProductIds as unknown as string[],
    related_tool_ids: (row.relatedToolIds as string[] | null) ?? [],
    author: mapAuthor(row.author),
    publish_date: ISO_DAY(row.publishDate),
    updated_at: row.updatedAt.toISOString(),
    reading_minutes_fa: readingMinutesForBlocks(bodyFa, "fa"),
    reading_minutes_en: readingMinutesForBlocks(bodyEn, "en"),
    // T1 — rich content (absent when empty → byte-identical legacy renders)
    takeaways: sanitizeTakeaways(row.takeawaysJson),
    ...(optStr(row.seriesName) ? { series_name: optStr(row.seriesName) } : {}),
    ...(row.seriesPosition != null ? { series_position: row.seriesPosition } : {}),
    ...(optStr(row.metaTitleFa) ? { meta_title_fa: optStr(row.metaTitleFa) } : {}),
    ...(optStr(row.metaTitleEn) ? { meta_title_en: optStr(row.metaTitleEn) } : {}),
    ...(optStr(row.metaDescriptionFa) ? { meta_description_fa: optStr(row.metaDescriptionFa) } : {}),
    ...(optStr(row.metaDescriptionEn) ? { meta_description_en: optStr(row.metaDescriptionEn) } : {}),
  };
}

/**
 * imagesJson sanitizer — editorial garbage (non-strings / blanks / dupes)
 * must never crash or flicker a public gallery (same spirit as
 * normalizeBodyBlocks). Order preserved, primary cover deduped by callers.
 */
function sanitizeImageList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry.trim() && !out.includes(entry.trim())) {
      out.push(entry.trim());
    }
  }
  return out;
}

function mapProduct(row: FullProduct): Product {
  const mappedVariants: ProductVariant[] = (row.variants ?? [])
    .filter((variant) => variant.priceAmountToman != null && variant.priceAmountToman > BigInt(0))
    .map((variant) => ({
      id: variant.id,
      name_fa: variant.nameFa ?? variant.nameEn ?? "",
      name_en: variant.nameEn ?? variant.nameFa ?? "",
      sku: variant.sku ?? null,
      price_fa: formatProductPrice(variant.priceAmountToman, true),
      price_en: formatProductPrice(variant.priceAmountToman, false),
      price_toman: variant.priceAmountToman?.toString() ?? undefined,
      in_stock: isProductAvailable(
        row.inStock,
        variant.stockQuantity ?? row.stockQuantity,
        variant.stockQuantity != null ? variant.reservedQuantity : row.reservedQuantity,
      ),
      stock_quantity: variant.stockQuantity ?? null,
    }));

  return {
    id: row.id,
    slug: row.slug,
    updated_at: row.updatedAt.toISOString(),
    name_fa: row.nameFa,
    name_en: row.nameEn,
    blurb_fa: row.blurbFa,
    blurb_en: row.blurbEn,
    price_fa: formatProductPrice(row.priceAmountToman, true),
    price_en: formatProductPrice(row.priceAmountToman, false),
    price_toman: row.priceAmountToman?.toString() ?? undefined,
    image: row.image ?? undefined,
    vertical: row.verticalId ?? undefined,
    published: row.published,
    tags: (row.tagSlugs as unknown as string[] | null) ?? row.tags.map((t) => t.slug),
    related_recipe_ids: row.relatedRecipeIds as unknown as string[],
    related_article_ids: row.relatedArticleIds as unknown as string[],
    related_product_ids: row.relatedProductIds as unknown as string[],
    related_tool_ids: (row.relatedToolIds as string[] | null) ?? [],
    /* /shop/:slug detail surface (R5a item 2) */
    why_chose_fa: row.whyChoseFa,
    why_chose_en: row.whyChoseEn,
    in_stock: isProductAvailable(row.inStock, row.stockQuantity, row.reservedQuantity),
    sku: row.sku,
    images: sanitizeImageList(row.imagesJson),
    ...(mappedVariants.length > 0 ? { variants: mappedVariants } : {}),
    ...(optStr(row.metaTitleFa) ? { meta_title_fa: optStr(row.metaTitleFa) } : {}),
    ...(optStr(row.metaTitleEn) ? { meta_title_en: optStr(row.metaTitleEn) } : {}),
    ...(optStr(row.metaDescriptionFa) ? { meta_description_fa: optStr(row.metaDescriptionFa) } : {}),
    ...(optStr(row.metaDescriptionEn) ? { meta_description_en: optStr(row.metaDescriptionEn) } : {}),
    // PHASE 3A — partner attribution (absent for BYTE-owned editorial)
    ...(row.partner ? { partner: { name: row.partner.businessName, slug: row.partner.slug } } : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Verticals (world registry)                                          */
/* ------------------------------------------------------------------ */

export async function getVerticals(): Promise<Vertical[]> {
  const rows = await db.vertical.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return rows.map(mapVertical);
}

export async function getVertical(id: string): Promise<Vertical | undefined> {
  const row = await db.vertical.findUnique({ where: { id } });
  return row ? mapVertical(row) : undefined;
}

/* ------------------------------------------------------------------ */
/* Ingredients (registry)                                              */
/* ------------------------------------------------------------------ */

export async function getIngredient(id: string): Promise<Ingredient | undefined> {
  const row = await db.ingredient.findUnique({ where: { id } });
  return row ? mapIngredient(row) : undefined;
}

/* ------------------------------------------------------------------ */
/* Recipes + variations                                                */
/* ------------------------------------------------------------------ */

const FULL_RECIPE_INCLUDE = {
  secondaryVerticals: { select: { id: true } },
  variations: {
    where: { published: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: FULL_VARIATION_INCLUDE,
  },
  tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  ...PARTNER_PUBLIC_INCLUDE,
} satisfies Prisma.RecipeInclude;

const PREVIEW_RECIPE_INCLUDE = {
  secondaryVerticals: { select: { id: true } },
  variations: {
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: FULL_VARIATION_INCLUDE,
  },
  tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
  ...PARTNER_PUBLIC_INCLUDE,
} satisfies Prisma.RecipeInclude;

export async function getRecipes(vertical?: string): Promise<RecipeFamily[]> {
  const rows = await db.recipe.findMany({
    where: {
      published: true,  // ← این خط اضافه شد
      ...PUBLIC_APPROVAL, // PHASE 3A — moderation + partner-status gate
      ...PUBLIC_RECIPE_HAS_VARIATION,
      ...(vertical ? { AND: [{ OR: [{ verticalId: vertical }, { secondaryVerticals: { some: { id: vertical } } }] }] } : {}),
    },
    include: FULL_RECIPE_INCLUDE,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return mapPublicRecipeRows(rows);
}

export async function getRecipeBySlug(slug: string): Promise<RecipeFamily | undefined> {
  const row = await db.recipe.findFirst({
    where: { slug, published: true, ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
    include: FULL_RECIPE_INCLUDE,
  });
  return row ? (await mapPublicRecipeRows([row]))[0] : undefined;
}

/**
 * Rail E8 — DRAFT-TOLERANT twin of getRecipeBySlug for the editor PREVIEW
 * routes ONLY. Identical include + mapper (so the preview is pixel-identical
 * to the public page), but the published/approval gates are dropped — this
 * returns the CURRENT draft state, including for a recipe that is live.
 * Server-only; the preview routes gate on editor+ BEFORE calling this, so a
 * draft row never reaches an unauthenticated caller. Pro content is included
 * (the editor authored it — preview must show the real thing).
 */
export async function getRecipePreviewBySlug(slug: string): Promise<RecipeFamily | undefined> {
  const row = await db.recipe.findFirst({
    where: { slug },
    include: PREVIEW_RECIPE_INCLUDE,
  });
  return row ? mapRecipe(row, true) : undefined;
}

/**
 * Rail E8 — the preview snapshot: the public site bundle with the draft
 * recipe SWAPPED IN place of any published twin of the same slug (spec:
 * preview shows what the NEXT publish will look like, not the live row).
 * Pure merge is exported below for tests.
 */
export function mergePreviewRecipes(
  published: RecipeFamily[],
  draft: RecipeFamily,
): RecipeFamily[] {
  return [...published.filter((r) => r.slug !== draft.slug), draft];
}

export async function getVariation(
  recipeSlug: string,
  variationSlug: string,
): Promise<{ recipe: RecipeFamily; variation: Variation } | undefined> {
  const recipe = await getRecipeBySlug(recipeSlug);
  const variation = recipe?.variations.find((v) => v.slug === variationSlug);
  return recipe && variation ? { recipe, variation } : undefined;
}

/**
 * Featured pick (server twin of "@/data/client"). Fallback: the first
 * recipe when nothing is marked featured. Undefined ONLY when the
 * database has zero recipes — callers render an empty state, never crash.
 */
export async function getFeaturedRecipe(): Promise<RecipeFamily | undefined> {
  const recipes = await getRecipes();
  return recipes.find((r) => r.featured) ?? recipes[0];
}

/* ------------------------------------------------------------------ */
/* Articles (LOG)                                                      */
/* ------------------------------------------------------------------ */

export async function getArticles(vertical?: string): Promise<Article[]> {
  const rows = await db.article.findMany({
    where: {
      published: true,  // ← این خط اضافه شد
      ...(vertical ? { verticalId: vertical } : {}),
    },
    include: { tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, ...AUTHOR_INCLUDE },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const viewer = await resolveViewer();
  const list = rows.map((row) => projectArticleForAccess(mapArticle(row), viewer.accessLevel));
  return list.sort((a, b) => b.publish_date.localeCompare(a.publish_date));
}

export async function getArticleBySlug(slug: string): Promise<Article | undefined> {
  const row = await db.article.findUnique({
    where: { slug, published: true },  // ← این خط تغییر کرد
    include: { tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, ...AUTHOR_INCLUDE },
  });
  if (!row) return undefined;
  const viewer = await resolveViewer();
  return projectArticleForAccess(mapArticle(row), viewer.accessLevel);
}

export async function getLatestArticles(count: number): Promise<Article[]> {
  return (await getArticles()).slice(0, count);
}

export async function getRelatedArticles(recipe: RecipeFamily): Promise<Article[]> {
  const found = await Promise.all(
    recipe.related_article_ids.map((slug) => getArticleBySlug(slug)),
  );
  return found.filter((a): a is Article => Boolean(a));
}

export async function getRelatedRecipes(article: Article): Promise<RecipeFamily[]> {
  const found = await Promise.all(
    article.related_recipe_ids.map((slug) => getRecipeBySlug(slug)),
  );
  return found.filter((r): r is RecipeFamily => Boolean(r));
}

/**
 * All article tags with usage counts, sorted most-used first (ties: A->Z).
 * Feeds the /log tag filter chips.
 */
export async function getArticleTags(): Promise<Array<{ tag: string; count: number }>> {
  const counts = new Map<string, number>();
  for (const a of await getArticles()) {
    for (const tag of a.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

/* ------------------------------------------------------------------ */
/* Tags registry + PANTRY products                                     */
/* ------------------------------------------------------------------ */

export async function getTags(): Promise<Tag[]> {
  const rows = await db.tag.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return rows.map(mapTag);
}

export async function getTagBySlug(slug: string): Promise<Tag | undefined> {
  const row = await db.tag.findUnique({ where: { slug } });
  return row ? mapTag(row) : undefined;
}

/** Published-only content bundle for one tag - feeds the /tags/:slug page. */
export async function getTaggables(slug: string): Promise<{
  recipes: RecipeFamily[];
  articles: Article[];
  products: Product[];
}> {
  const [viewer, recipeRows, articleRows, productRows] = await Promise.all([
    resolveViewer(),
    db.recipe.findMany({
      where: {
        published: true,
        ...PUBLIC_APPROVAL,
        ...PUBLIC_RECIPE_HAS_VARIATION,
        tags: { some: { slug } },
      },
      include: FULL_RECIPE_INCLUDE,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.article.findMany({
      where: {
        published: true,
        OR: [{ tagSlugs: { array_contains: slug } }, { tags: { some: { slug } } }],
      },
      include: { tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, ...AUTHOR_INCLUDE },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
    db.product.findMany({
      where: {
        published: true,
        ...PUBLIC_APPROVAL,
        AND: [{ OR: [{ tagSlugs: { array_contains: slug } }, { tags: { some: { slug } } }] }],
      },
      include: FULL_PRODUCT_INCLUDE,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    }),
  ]);
  const [recipes, articles, products] = [
    await mapPublicRecipeRows(recipeRows, viewer.accessLevel),
    articleRows
      .map((row) => projectArticleForAccess(mapArticle(row), viewer.accessLevel))
      .sort((a, b) => b.publish_date.localeCompare(a.publish_date)),
    productRows.map(mapProduct),
  ];
  return {
    recipes: recipes.filter((r) => r.tags.includes(slug)),
    articles: articles.filter((a) => a.tags.includes(slug)),
    products: products.filter((p) => p.published && p.tags.includes(slug)),
  };
}

/**
 * Raw usage counts (incl. unpublished products) - feeds the admin's
 * "tag is in use" delete warning.
 */
export async function getTagUsage(slug: string): Promise<{
  recipes: number;
  articles: number;
  products: number;
}> {
  const [recipes, articles, products] = await Promise.all([
    getRecipes(),
    getArticles(),
    allProducts(),
  ]);
  return {
    recipes: recipes.filter((r) => r.tags.includes(slug)).length,
    articles: articles.filter((a) => a.tags.includes(slug)).length,
    products: products.filter((p) => p.tags.includes(slug)).length,
  };
}

/**
 * Normalized tag lookup across slug + both names - powers the editor
 * multi-select search and its create-on-type existence check.
 */
export async function searchTags(query: string): Promise<Tag[]> {
  const q = normalizeFa(query);
  if (!q) return [];
  const tags = await getTags();
  return tags.filter((t) =>
    [t.slug, t.name_fa, t.name_en].some((v) => normalizeFa(v).includes(q)),
  );
}

/** ALL products incl. unpublished (raw internal helper - parity with the JSON era). */
async function allProducts(): Promise<Product[]> {
  const rows = await db.product.findMany({
    include: FULL_PRODUCT_INCLUDE,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(mapProduct);
}

/** Published products, optionally filtered by world. Shop shelf contract.
 *  PHASE 3A — only approvalStatus=approved AND (BYTE-owned OR approved partner). */
export async function getProducts(vertical?: string): Promise<Product[]> {
  const rows = await db.product.findMany({
    where: { published: true, ...PUBLIC_APPROVAL },
    include: FULL_PRODUCT_INCLUDE,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const list = rows.map(mapProduct);
  return vertical ? list.filter((p) => p.vertical === vertical) : list;
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  const row = await db.product.findUnique({
    where: { slug },
    include: FULL_PRODUCT_INCLUDE,
  });
  return row ? mapProduct(row) : undefined;
}

/**
 * Published-only product lookup — the /shop/:slug detail contract (R5a
 * item 2). PHASE 3A — pending/rejected partner products 404 like
 * unpublished ones. Unpublished or unknown slugs → null → the route
 * renders a real 404.
 */
export async function getPublicProductBySlug(slug: string): Promise<Product | null> {
  const row = await db.product.findFirst({
    where: { slug, published: true, ...PUBLIC_APPROVAL },
    include: FULL_PRODUCT_INCLUDE,
  });
  return row ? mapProduct(row) : null;
}

/* ------------------------------------------------------------------ */
/* PHASE 3A — public partner directory                                 */
/* ------------------------------------------------------------------ */

/** Public card shape for /partners (approved partners only, by contract). */
export interface PublicPartnerCard {
  name: string;
  slug: string;
  bio_fa: string | null;
  bio_en: string | null;
  logo?: string;
  website?: string;
  instagram?: string;
  verticals: string[];
  trusted?: boolean;
}

function mapPartnerCard(row: {
  businessName: string;
  slug: string;
  bioFa: string | null;
  bioEn: string | null;
  logoUrl: string | null;
  website: string | null;
  instagram: string | null;
  isTrusted: boolean;
  verticals: { id: string }[];
}): PublicPartnerCard {
  return {
    name: row.businessName,
    slug: row.slug,
    bio_fa: row.bioFa,
    bio_en: row.bioEn,
    ...(row.logoUrl ? { logo: row.logoUrl } : {}),
    ...(row.website ? { website: row.website } : {}),
    ...(row.instagram ? { instagram: row.instagram } : {}),
    verticals: row.verticals.map((v) => v.id),
    ...(row.isTrusted ? { trusted: true } : {}),
  };
}

/** /partners directory — approved partners, seed order. */
export async function getApprovedPartners(): Promise<PublicPartnerCard[]> {
  const rows = await db.partner.findMany({
    where: { status: "approved" },
    include: { verticals: { orderBy: { id: "asc" } } },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(mapPartnerCard);
}

/** /partners/:slug profile — approved partner + its approved, published content. */
export async function getPartnerBySlug(
  slug: string,
): Promise<
  | {
      profile: PublicPartnerCard;
      story_fa: string | null;
      story_en: string | null;
      products: Product[];
      recipes: RecipeFamily[];
    }
  | undefined
> {
  const row = await db.partner.findUnique({
    where: { slug },
    include: {
      verticals: { orderBy: { id: "asc" } },
      products: {
        where: { published: true, approvalStatus: "approved" },
        include: FULL_PRODUCT_INCLUDE,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
      recipes: {
        where: { published: true, approvalStatus: "approved", ...PUBLIC_RECIPE_HAS_VARIATION },
        include: FULL_RECIPE_INCLUDE,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!row || row.status !== "approved") return undefined;
  return {
    profile: mapPartnerCard(row),
    story_fa: row.storyFa,
    story_en: row.storyEn,
    products: row.products.map(mapProduct),
    recipes: await mapPublicRecipeRows(row.recipes),
  };
}

/* ------------------------------------------------------------------ */
/* Misc contracts                                                      */
/* ------------------------------------------------------------------ */

/**
 * Dice-key pick: one random variation, returned as a deep-link pair.
 * (Server-side twin of the client dice - kept for contract completeness.)
 * Undefined when there is no pickable variation (empty database, or zero
 * variations on every recipe) — callers no-op safely.
 */
export async function getRandomVariation(): Promise<{ recipeSlug: string; variationSlug: string } | undefined> {
  const recipes = await getRecipes();
  if (recipes.length === 0) return undefined;
  const recipe = recipes[Math.floor(Math.random() * recipes.length)];
  const variation = recipe.variations[Math.floor(Math.random() * recipe.variations.length)];
  if (!variation) return undefined;
  return { recipeSlug: recipe.slug, variationSlug: variation.slug };
}

/** Salt % of a formula (all items whose ingredient is a salt). */
export async function formulaSalt(formula: Formula): Promise<number> {
  const ingredients = await db.ingredient.findMany();
  const types = new Map(ingredients.map((g) => [g.id, g.type]));
  return formula.items
    .filter((i) => types.get(i.ingredient) === "salt")
    .reduce((sum, i) => sum + i.bakers_pct, 0);
}

/** Stable content stats (used by the about screen + future dashboards). */
export async function getDataStats() {
  const [recipes, articles, ingredientCount, verticalCount] = await Promise.all([
    getRecipes(),
    getArticles(),
    db.ingredient.count(),
    db.vertical.count(),
  ]);
  return {
    families: recipes.length,
    variations: recipes.reduce((n, r) => n + r.variations.length, 0),
    articles: articles.length,
    ingredients: ingredientCount,
    worlds: verticalCount,
  };
}

/* ------------------------------------------------------------------ */
/* C1 AUTHOR PROFILES — /writers/[slug]                                */
/* ------------------------------------------------------------------ */

export interface AuthorProfile {
  name: string;
  username: string | null;
  title: string | null;
  /** R1 — raw role string ("admin"|"editor"|"user"|"partner") for the badge */
  role: string;
  avatar: string | null;
  slug: string;
  bio_fa: string | null;
  bio_en: string | null;
  editor_profile: ReturnType<typeof parseEditorialProfile>;
  articles: Array<{ slug: string; title_fa: string; title_en: string; publish_date: string }>;
  recipes: Array<{ slug: string; title_fa: string; title_en: string; variation_count: number }>;
  authored_variations: Array<{ family_slug: string; family_title_fa: string; family_title_en: string; slug: string; name_fa: string; name_en: string }>;
}

/**
 * Public author profile by slug: the user (must have a slug — users
 * without one are not authors and 404 here) plus their PUBLISHED
 * articles/recipes, newest articles first, seed-order recipes.
 */
export async function getAuthorProfileBySlug(slug: string): Promise<AuthorProfile | undefined> {
  const user = await db.user.findFirst({
    where: { slug, isActive: true },
    select: {
      name: true,
      username: true,
      role: true,
      title: true,
      avatar: true,
      bioFa: true,
      bioEn: true,
      editorProfile: true,
      articles: {
        where: { published: true, statusFa: "published", statusEn: "published" },
        orderBy: [{ publishDate: "desc" }],
        select: { slug: true, titleFa: true, titleEn: true, publishDate: true },
      },
      recipes: {
        where: { published: true, statusFa: "published", statusEn: "published", ...PUBLIC_APPROVAL, variations: { some: { published: true, statusFa: "published", statusEn: "published" } } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          slug: true, titleFa: true, titleEn: true,
          variations: { where: { published: true, statusFa: "published", statusEn: "published" }, select: { id: true } },
        },
      },
      authoredVariations: {
        where: {
          published: true, statusFa: "published", statusEn: "published",
          recipe: { is: { published: true, statusFa: "published", statusEn: "published", ...PUBLIC_APPROVAL } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        select: { slug: true, nameFa: true, nameEn: true, recipe: { select: { slug: true, titleFa: true, titleEn: true } } },
      },
    },
  });
  if (!user) return undefined;

  return {
    name: user.name?.trim() || (user.username ? `@${user.username}` : "BYTE"),
    username: user.username,
    title: user.title,
    role: user.role,
    avatar: user.avatar,
    slug,
    bio_fa: user.bioFa,
    bio_en: user.bioEn,
    editor_profile: parseEditorialProfile(user.editorProfile),
    articles: user.articles.map((row) => ({ slug: row.slug, title_fa: row.titleFa, title_en: row.titleEn, publish_date: ISO_DAY(row.publishDate) })),
    // The public résumé needs catalogue labels only; never serialize full recipe bodies here.
    recipes: user.recipes.map((row) => ({ slug: row.slug, title_fa: row.titleFa, title_en: row.titleEn, variation_count: row.variations.length })),
    authored_variations: user.authoredVariations.map((row) => ({ family_slug: row.recipe.slug, family_title_fa: row.recipe.titleFa, family_title_en: row.recipe.titleEn, slug: row.slug, name_fa: row.nameFa, name_en: row.nameEn })),
  };
}

/* ------------------------------------------------------------------ */
/* Layout-level content snapshot (serves "@/data/client")              */
/* ------------------------------------------------------------------ */

export interface ContentSnapshot {
  verticals: Vertical[];
  ingredients: Ingredient[];
  tags: Tag[];
  recipes: RecipeFamily[];
  articles: Article[];
  products: Product[];
  /** absent only in older unit fixtures; public builds always provide it */
  playlists?: ContentPlaylist[];
}

/* ------------------- BYTE CLUB gating (R5b Phase 3) ------------------ */

export { LOCKED_STEP_TEXT, lockRecipeFamilyForFree, lockVariationForViewer } from "@/lib/recipe-visibility";

/** Apply Club filtering to every public recipe projection, including direct
 * writer/partner queries that do not flow through the root content snapshot. */
async function mapPublicRecipeRows(
  rows: FullRecipe[],
  accessLevel?: ContentAccessLevel,
): Promise<RecipeFamily[]> {
  const resolvedAccessLevel = accessLevel ?? (await resolveViewer()).accessLevel;
  return rows.map((row) => {
    const mapped = mapRecipe(row, resolvedAccessLevel !== "public");
    return projectRecipeForAccess(
      mapped,
      resolvedAccessLevel,
    );
  });
}

/**
 * ONE round of Postgres queries producing the full client content bundle.
 * Root layout awaits this once and hands it to <ContentProvider>; ISR bakes
 * it into every page render (revalidate: 60).
 *
 * R5b Phase 3 — viewer-aware variant: when the caller passes a viewer
 * (ONLY while gating is ON), unlocked viewers additionally receive
 * variation pro_notes, locked viewers get the sanitized bundle (pro step
 * bodies + pro notes replaced server-side). The default call (no viewer)
 * is byte-identical to the pre-gating behavior — gating OFF changes
 * nothing anywhere.
 */
export async function buildContentSnapshot(
  viewer?: { accessLevel: ContentAccessLevel } | null,
): Promise<ContentSnapshot> {
  const accessLevel = viewer?.accessLevel ?? "public";
  const includeProNotes = accessLevel !== "public";

  const [verticalRows, ingredientRows, tagRows, recipeRows, articleRows, productRows] =
    await Promise.all([
      db.vertical.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
      db.ingredient.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
      db.tag.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
      db.recipe.findMany({
        where: { published: true, ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
        include: FULL_RECIPE_INCLUDE,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      db.article.findMany({
        where: { published: true },  // ← این خط اضافه شد
        include: { tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, ...AUTHOR_INCLUDE },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      db.product.findMany({
        where: { published: true, ...PUBLIC_APPROVAL },  // ← PHASE 3A gate
        include: FULL_PRODUCT_INCLUDE,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ]);
  const recipes = recipeRows.map((row) =>
    projectRecipeForAccess(mapRecipe(row, includeProNotes), accessLevel),
  );
  const articles = articleRows.map((row) => projectArticleForAccess(mapArticle(row), accessLevel));

  return {
    verticals: verticalRows.map(mapVertical),
    ingredients: ingredientRows.map(mapIngredient),
    tags: tagRows.map(mapTag),
    recipes,
    articles,
    products: productRows.map(mapProduct),
    // Collections are fetched by placement or slug on the server; keeping the
    // global client snapshot empty prevents every page from serializing the
    // whole curated catalog and all of its item references.
    playlists: [],
  };
}

/**
 * Rail E8 — the FULL preview bundle: the public snapshot with the draft
 * swapped in. Returns null when the slug is unknown entirely (→ 404).
 * Callers MUST have already gated on editor+ before calling.
 */
export async function buildPreviewSnapshot(
  slug: string,
): Promise<{ snapshot: ContentSnapshot; draft: RecipeFamily } | null> {
  const draft = await getRecipePreviewBySlug(slug);
  if (!draft) return null;
  const base = await buildContentSnapshot();
  return {
    snapshot: { ...base, recipes: mergePreviewRecipes(base.recipes, draft) },
    draft,
  };
}

/* ------------------------------------------------------------------ */
/* PHASE 1.3 — homepage dynamic queries (server components)            */
/* ------------------------------------------------------------------ */
/** Homepage "Featured Recipes" — published + featured, seed order, capped. */
export async function getFeaturedRecipes(limit = 6): Promise<RecipeFamily[]> {
  const rows = await db.recipe.findMany({
    where: { published: true, featured: true, ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit,
    include: FULL_RECIPE_INCLUDE,
  });
  return (await mapPublicRecipeRows(rows)).map(catalogRecipe);
}

/** Homepage "Recently Added" — latest published, newest first. */
export async function getRecentRecipes(limit = 6): Promise<RecipeFamily[]> {
  const rows = await db.recipe.findMany({
    where: { published: true, ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: FULL_RECIPE_INCLUDE,
  });
  return (await mapPublicRecipeRows(rows)).map(catalogRecipe);
}

/** Homepage "Explore Categories" — up to `perVertical` newest recipes per vertical id. */
export async function getRecipesByVerticals(
  verticalIds: string[],
  perVertical = 3,
): Promise<Record<string, RecipeFamily[]>> {
  const rows = await db.recipe.findMany({
    where: { published: true, AND: [{ OR: [{ verticalId: { in: verticalIds } }, { secondaryVerticals: { some: { id: { in: verticalIds } } } }] }], ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: FULL_RECIPE_INCLUDE,
  });
  const out: Record<string, FullRecipe[]> = {};
  for (const id of verticalIds) out[id] = [];
  for (const row of rows) {
    for (const id of new Set([row.verticalId, ...row.secondaryVerticals.map((vertical) => vertical.id)])) {
      const bucket = out[id];
      if (bucket && bucket.length < perVertical) bucket.push(row);
    }
  }
  const mapped: Record<string, RecipeFamily[]> = {};
  for (const [id, bucket] of Object.entries(out)) {
    mapped[id] = (await mapPublicRecipeRows(bucket)).map(catalogRecipe);
  }
  return mapped;
}

/* ------------------------------------------------------------------ */
/* SEO1b — server-only JSON-LD context resolvers (G2 choke point).     */
/* Pages feed THESE to @/lib/seo/jsonld (the single LD source); the   */
/* returned shapes are never sent to the client.                      */
/* ------------------------------------------------------------------ */

export interface RecipeSeoContext {
  family: RecipeLdFamily;
  variation: RecipeLdVariation;
  faq: { q_fa: string; q_en: string; a_fa: string; a_en: string }[];
}


/**
 * Resolve the FULL RecipeJsonLdInput for one variation (default: first).
 * Honesty rules baked in: dates come from the real row timestamps, tags
 * carry their ONT1 `group` (heritage → cuisine), ingredient ids resolve to
 * bilingual display names, and while gating is ON the instructions mirror
 * the FREE view (locked steps are dropped by the builder, never advertised).
 */
export async function getRecipeSeoContext(
  recipeSlug: string,
  variationSlug?: string,
  resolvedFamily?: RecipeFamily,
  resolvedSnapshot?: ContentSnapshot,
): Promise<RecipeSeoContext | null> {
  const family = resolvedFamily ?? (variationSlug
    ? (await getVariation(recipeSlug, variationSlug))?.recipe
    : await getRecipeBySlug(recipeSlug));
  if (!family) return null;
  const variation =
    family.variations.find((v) => v.slug === variationSlug) ?? family.variations[0];
  if (!variation) return null;

  const ingredientIds = new Set(variation.formula.items.map((item) => item.ingredient));
  const [row, tagRows, vertical, ingredientRows] = await Promise.all([
    db.recipe.findUnique({
      where: { slug: family.slug },
      select: { createdAt: true, updatedAt: true },
    }),
    db.tag.findMany({
      where: { slug: { in: family.tags } },
      select: { nameFa: true, nameEn: true, group: true },
    }),
    resolvedSnapshot
      ? resolvedSnapshot.verticals.find((item) => item.id === family.vertical)
      : getVertical(family.vertical),
    resolvedSnapshot
      ? resolvedSnapshot.ingredients
          .filter((item) => ingredientIds.has(item.id))
          .map((item) => ({ id: item.id, nameFa: item.name_fa, nameEn: item.name_en }))
      : db.ingredient.findMany({
          where: { id: { in: [...ingredientIds] } },
          select: { id: true, nameFa: true, nameEn: true },
        }),
  ]);
  const view = family;
  const vView = view.variations.find((v) => v.slug === variation.slug) ?? variation;
  const ingById = new Map(ingredientRows.map((g) => [g.id, g]));
  const computedNutrition = await getRecipeNutrition(recipeSlug, variation.slug);
  const perServing = computedNutrition?.perServing;

  return {
    family: {
      slug: family.slug,
      title_fa: family.title_fa,
      title_en: family.title_en,
      description_fa: family.description_fa,
      description_en: family.description_en,
      image: family.image,
      authorName: vView.author?.name ?? null,
      authorUsername: vView.author?.username ?? null,
      authorSlug: vView.author?.slug ?? null,
      datePublished: row?.createdAt.toISOString() ?? null,
      dateModified: row?.updatedAt.toISOString() ?? null,
      prep_min: family.prep_min,
      cook_min: family.cook_min,
      rest_min: family.rest_min ?? null,
      servings: effectiveServings(vView, family),
      verticalNameEn: vertical?.name_en ?? null,
      tags: tagRows.map((tg) => ({ name_fa: tg.nameFa, name_en: tg.nameEn, group: tg.group })),
      nutrition: perServing ? {
        calories: computedNutrition!.coverage.covered === computedNutrition!.coverage.total ? perServing.kcal : null,
        protein_g: perServing.proteinG,
        carbs_g: perServing.carbsG,
        fat_g: perServing.fatG,
      } : null,
    },
    variation: {
      slug: vView.slug,
      name_fa: vView.name_fa,
      name_en: vView.name_en,
        measure_mode: vView.measure_mode ?? "bakers",
      formula: {
        target: vView.formula.target,
        items: vView.formula.items.map((it) => ({
          name_fa: ingById.get(it.ingredient)?.nameFa ?? it.ingredient,
          name_en: ingById.get(it.ingredient)?.nameEn ?? it.ingredient,
          bakers_pct: it.bakers_pct,
          unit: it.unit ?? "g",
        })),
      },
      steps: vView.steps.map((s) => ({ text_fa: s.text_fa, text_en: s.text_en, locked: s.locked })),
    },
    faq: (view.faq ?? []).map((r) => ({ q_fa: r.q_fa, q_en: r.q_en, a_fa: r.a_fa, a_en: r.a_en })),
  };
}

/** Resolve the ArticleLd input bag for /log/:slug JSON-LD. */
export async function getArticleSeoContext(slug: string): Promise<ArticleLd | null> {
  const article = await getArticleBySlug(slug);
  if (!article) return null;
  const [row, tagRows] = await Promise.all([
    db.article.findUnique({ where: { slug: article.slug }, select: { updatedAt: true } }),
    db.tag.findMany({
      where: { slug: { in: article.tags } },
      select: { nameFa: true, nameEn: true },
    }),
  ]);
  return {
    slug: article.slug,
    title_fa: article.title_fa,
    title_en: article.title_en,
    excerpt_fa: article.excerpt_fa,
    excerpt_en: article.excerpt_en,
    cover: article.cover || null,
    datePublished: article.publish_date,
    dateModified: row?.updatedAt.toISOString() ?? null,
    author: article.author
      ? { name: article.author.name, title: article.author.title, slug: article.author.slug, username: article.author.username }
      : null,
    tags: tagRows.map((tg) => ({ name_fa: tg.nameFa, name_en: tg.nameEn })),
  };
}

/* ------------------------------------------------------------------ */
/* PHASE 3.1 — Lightweight Catalog Snapshot, Single-Entity & Paginated */
/* ------------------------------------------------------------------ */

const AUTHOR_PUBLIC_SELECT = {
  select: { name: true, username: true, title: true, avatar: true, slug: true },
};

const BASE_CATALOG_VARIATION_SELECT = {
  id: true,
  slug: true,
  nameFa: true,
  nameEn: true,
  accessLevel: true,
  difficulty: true,
  servings: true,
  source: true,
  fermentType: true,
  fermentHours: true,
  fermentTempC: true,
  targetPieces: true,
  targetWeightPerPieceG: true,
  measureMode: true,
  ratioLabel: true,
  relatedArticleIds: true,
  relatedProductIds: true,
  relatedToolIds: true,
  updatedAt: true,
  author: AUTHOR_PUBLIC_SELECT,
} satisfies Prisma.RecipeVariationSelect;

const CATALOG_RECIPE_BASE_FIELDS = {
  id: true,
  slug: true,
  verticalId: true,
  category: true,
  titleFa: true,
  titleEn: true,
  descriptionFa: true,
  descriptionEn: true,
  image: true,
  difficulty: true,
  prepMin: true,
  cookMin: true,
  restMin: true,
  servings: true,
  showFormulaCalculator: true,
  featured: true,
  accessLevel: true,
  relatedRecipeIds: true,
  relatedArticleIds: true,
  relatedProductIds: true,
  relatedToolIds: true,
  updatedAt: true,
  secondaryVerticals: { select: { id: true } },
  tags: { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }], select: { slug: true } },
  ...PARTNER_PUBLIC_INCLUDE,
};

const CATALOG_RECIPE_SELECT = {
  ...CATALOG_RECIPE_BASE_FIELDS,
  variations: {
    where: { published: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      ...BASE_CATALOG_VARIATION_SELECT,
      items: {
        orderBy: { order: "asc" },
        select: {
          ingredientId: true,
          bakersPct: true,
          isFlour: true,
          isWater: true,
          unit: true,
        },
      },
    },
  },
} satisfies Prisma.RecipeSelect;

const SHELL_RECIPE_SELECT = {
  ...CATALOG_RECIPE_BASE_FIELDS,
  variations: {
    where: { published: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: BASE_CATALOG_VARIATION_SELECT,
  },
} satisfies Prisma.RecipeSelect;

type CatalogRecipeRow = Prisma.RecipeGetPayload<{ select: typeof CATALOG_RECIPE_SELECT }>;
type ShellRecipeRow = Prisma.RecipeGetPayload<{ select: typeof SHELL_RECIPE_SELECT }>;

const CATALOG_ARTICLE_SELECT = {
  id: true,
  accessLevel: true,
  isSample: true,
  slug: true,
  titleFa: true,
  titleEn: true,
  excerptFa: true,
  excerptEn: true,
  cover: true,
  verticalId: true,
  tagSlugs: true,
  tags: { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }], select: { slug: true } },
  relatedRecipeIds: true,
  relatedArticleIds: true,
  relatedProductIds: true,
  relatedToolIds: true,
  publishDate: true,
  updatedAt: true,
  takeawaysJson: true,
  seriesName: true,
  seriesPosition: true,
  metaTitleFa: true,
  metaTitleEn: true,
  metaDescriptionFa: true,
  metaDescriptionEn: true,
  ...AUTHOR_INCLUDE,
} satisfies Prisma.ArticleSelect;

type CatalogArticleRow = Prisma.ArticleGetPayload<{ select: typeof CATALOG_ARTICLE_SELECT }>;

function mapCatalogRecipeRow(row: CatalogRecipeRow | ShellRecipeRow, accessLevel: ContentAccessLevel): RecipeFamily {
  const lastUpdated = Math.max(
    row.updatedAt.getTime(),
    ...row.variations.map((variation) => variation.updatedAt.getTime()),
  );
  const mapped: RecipeFamily = {
    id: row.id,
    slug: row.slug,
    access_level: row.accessLevel === "club" || row.accessLevel === "pro" ? row.accessLevel : "public",
    updated_at: new Date(lastUpdated).toISOString(),
    title_fa: row.titleFa,
    title_en: row.titleEn,
    vertical: row.verticalId,
    secondary_verticals: row.secondaryVerticals.map((vertical) => vertical.id),
    category: row.category ?? "",
    difficulty: row.difficulty as Difficulty,
    prep_min: row.prepMin,
    cook_min: row.cookMin,
    description_fa: row.descriptionFa,
    description_en: row.descriptionEn,
    story_fa: [],
    story_en: [],
    image: row.image,
    tags: row.tags.map((tag) => tag.slug),
    show_formula_calculator: row.showFormulaCalculator,
    ...(row.featured ? { featured: true } : {}),
    servings: row.servings > 0 ? row.servings : 4,
    ...(row.restMin != null ? { rest_min: row.restMin } : {}),
    variations: row.variations.map((v) => {
      const author = mapAuthor(v.author);
      const measureMode =
        v.measureMode === "standard" || v.measureMode === "ratio" ? v.measureMode : "bakers";
      const variationItems = "items" in v ? v.items : [];
      return {
        id: v.id,
        access_level: v.accessLevel === "club" || v.accessLevel === "pro" ? v.accessLevel : "public",
        slug: v.slug,
        name_fa: v.nameFa,
        name_en: v.nameEn,
        formula: {
          target: {
            pieces: v.targetPieces,
            weight_per_piece_g: v.targetWeightPerPieceG,
          },
          items: variationItems.map((it) =>
            measureMode === "bakers"
              ? mapItem(it)
              : { ingredient: it.ingredientId, bakers_pct: 0 },
          ),
        },
        fermentation: {
          time_h: v.fermentHours,
          temp_c: v.fermentTempC,
          type: v.fermentType,
        },
        steps: [],
        source: v.source,
        related_article_ids: (v.relatedArticleIds as string[] | null) ?? [],
        related_product_ids: (v.relatedProductIds as string[] | null) ?? [],
        related_tool_ids: (v.relatedToolIds as string[] | null) ?? [],
        ...(author ? { author } : {}),
        ...(v.servings != null ? { servings: v.servings } : {}),
        ...( ["easy", "medium", "advanced", "professional"].includes(v.difficulty ?? "")
          ? { difficulty: v.difficulty as Difficulty }
          : {} ),
        measure_mode: measureMode,
        ...(measureMode === "ratio" ? { ratio_label: v.ratioLabel ?? null } : {}),
      };
    }),
    related_recipe_ids: row.relatedRecipeIds as unknown as string[],
    related_article_ids: row.relatedArticleIds as unknown as string[],
    related_product_ids: row.relatedProductIds as unknown as string[],
    related_tool_ids: (row.relatedToolIds as string[] | null) ?? [],
    ...(row.partner ? { partner: { name: row.partner.businessName, slug: row.partner.slug } } : {}),
  };

  return projectRecipeForAccess(mapped, accessLevel);
}

function projectCatalogArticle(
  row: FullArticle | CatalogArticleRow,
  accessLevel: ContentAccessLevel,
): Article {
  const projected = projectArticleForAccess(mapArticle(row), accessLevel);
  const {
    takeaways: _takeaways,
    meta_title_fa: _metaTitleFa,
    meta_title_en: _metaTitleEn,
    meta_description_fa: _metaDescriptionFa,
    meta_description_en: _metaDescriptionEn,
    ...rest
  } = projected;
  return { ...rest, body_fa: [], body_en: [] };
}

function projectCatalogProduct(row: FullProduct): Product {
  const mapped = mapProduct(row);
  const {
    images: _images,
    why_chose_fa: _whyChoseFa,
    why_chose_en: _whyChoseEn,
    meta_title_fa: _metaTitleFa,
    meta_title_en: _metaTitleEn,
    meta_description_fa: _metaDescriptionFa,
    meta_description_en: _metaDescriptionEn,
    ...rest
  } = mapped;
  return rest;
}

/**
 * Lightweight DB-projected content catalog for `/recipes` & `/search`.
 * Omits recipe steps, editorial stories, rich JSON blobs, and unused ingredients,
 * and replaces the nested 4-table `EXISTS` ingredient scan with one flat ID lookup.
 */
export async function buildCatalogContentSnapshot(
  viewer?: { accessLevel: ContentAccessLevel } | null,
): Promise<ContentSnapshot> {
  const accessLevel = viewer?.accessLevel ?? "public";
  const [verticalRows, tagRows, recipeRows, articleRows, productRows] =
    await Promise.all([
      db.vertical.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
      db.tag.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
      db.recipe.findMany({
        where: { published: true, ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
        select: CATALOG_RECIPE_SELECT,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      db.article.findMany({
        where: { published: true },
        select: CATALOG_ARTICLE_SELECT,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      db.product.findMany({
        where: { published: true, ...PUBLIC_APPROVAL },
        include: FULL_PRODUCT_INCLUDE,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ]);

  const usedIngredientIds = new Set<string>();
  for (const recipe of recipeRows) {
    for (const variation of recipe.variations) {
      for (const item of variation.items) {
        usedIngredientIds.add(item.ingredientId);
      }
    }
  }

  const ingredientRows = usedIngredientIds.size
    ? await db.ingredient.findMany({
        where: { id: { in: [...usedIngredientIds] } },
        select: { id: true, nameFa: true, nameEn: true, type: true },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      })
    : [];

  return {
    verticals: verticalRows.map(mapVertical),
    ingredients: ingredientRows.map(mapIngredient),
    tags: tagRows.map(mapTag),
    recipes: recipeRows.map((row) => mapCatalogRecipeRow(row, accessLevel)),
    articles: articleRows.map((row) => projectCatalogArticle(row, accessLevel)),
    products: productRows.map(projectCatalogProduct),
    playlists: [],
  };
}

/**
 * Slim shell snapshot for `(site)/layout.tsx` and `/` — omits `FormulaItem`
 * rows and skips `Ingredient` table scans completely for fast SSR & navigation.
 */
export async function buildSiteShellContentSnapshot(
  viewer?: { accessLevel: ContentAccessLevel } | null,
): Promise<ContentSnapshot> {
  const accessLevel = viewer?.accessLevel ?? "public";
  const [verticalRows, tagRows, recipeRows, articleRows, productRows] =
    await Promise.all([
      db.vertical.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
      db.tag.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
      db.recipe.findMany({
        where: { published: true, ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
        select: SHELL_RECIPE_SELECT,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      db.article.findMany({
        where: { published: true },
        select: CATALOG_ARTICLE_SELECT,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
      db.product.findMany({
        where: { published: true, ...PUBLIC_APPROVAL },
        include: FULL_PRODUCT_INCLUDE,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      }),
    ]);

  return {
    verticals: verticalRows.map(mapVertical),
    ingredients: [],
    tags: tagRows.map(mapTag),
    recipes: recipeRows.map((row) => mapCatalogRecipeRow(row, accessLevel)),
    articles: articleRows.map((row) => projectCatalogArticle(row, accessLevel)),
    products: productRows.map(projectCatalogProduct),
    playlists: [],
  };
}

/** Narrow per-slug recipe detail loader with only the referenced full Ingredient rows. */
export async function getPublicRecipeWithIngredients(
  slug: string,
  accessLevel: ContentAccessLevel = "public",
): Promise<{ recipe: RecipeFamily; ingredients: Ingredient[]; vertical: Vertical | null } | null> {
  const row = await db.recipe.findFirst({
    where: { slug, published: true, ...PUBLIC_APPROVAL, ...PUBLIC_RECIPE_HAS_VARIATION },
    include: FULL_RECIPE_INCLUDE,
  });
  if (!row) return null;

  const recipe = projectRecipeForAccess(mapRecipe(row, accessLevel !== "public"), accessLevel);
  const ingredientIds = [
    ...new Set(
      recipe.variations.flatMap((variation) => variation.formula.items.map((item) => item.ingredient)),
    ),
  ];

  const [ingredientRows, verticalRow] = await Promise.all([
    ingredientIds.length
      ? db.ingredient.findMany({
          where: { id: { in: ingredientIds } },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        })
      : Promise.resolve([]),
    db.vertical.findUnique({ where: { id: row.verticalId } }),
  ]);

  return {
    recipe,
    ingredients: ingredientRows.map(mapIngredient),
    vertical: verticalRow ? mapVertical(verticalRow) : null,
  };
}

/** Narrow per-slug article detail loader projected for the viewer's tier. */
export async function getPublicArticleForAccess(
  slug: string,
  accessLevel: ContentAccessLevel = "public",
): Promise<Article | null> {
  const row = await db.article.findFirst({
    where: { slug, published: true },
    include: { tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] }, ...AUTHOR_INCLUDE },
  });
  if (!row) return null;
  return projectCatalogArticleOrDetail(row, accessLevel);
}

function projectCatalogArticleOrDetail(row: FullArticle, accessLevel: ContentAccessLevel): Article {
  return projectArticleForAccess(mapArticle(row), accessLevel);
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function clampPageParams(page?: number, pageSize?: number, fallbackSize = 24) {
  const safePage = Number.isFinite(page) && (page ?? 0) >= 1 ? Math.floor(page!) : 1;
  const safeSize =
    Number.isFinite(pageSize) && (pageSize ?? 0) >= 1
      ? Math.min(60, Math.floor(pageSize!))
      : fallbackSize;
  return { page: safePage, pageSize: safeSize, skip: (safePage - 1) * safeSize };
}

function allowedLevels(accessLevel: ContentAccessLevel): ContentAccessLevel[] {
  return accessLevel === "pro"
    ? ["public", "club", "pro"]
    : accessLevel === "club"
      ? ["public", "club"]
      : ["public"];
}

/** SQL-paginated recipe cards query for web pagination and `/api/v1/recipes`. */
export async function queryPublicRecipesPage(params?: {
  page?: number;
  pageSize?: number;
  vertical?: string;
  category?: string;
  difficulty?: string;
  tag?: string;
  ingredient?: string;
  q?: string;
  sort?: "newest" | "az" | "quickest" | "featured";
  accessLevel?: ContentAccessLevel;
}): Promise<PaginatedResult<RecipeCardSummary>> {
  const { page, pageSize, skip } = clampPageParams(params?.page, params?.pageSize, 24);
  const filters: Prisma.RecipeWhereInput[] = [];

  if (params?.vertical?.trim()) {
    const v = params.vertical.trim();
    filters.push({ OR: [{ verticalId: v }, { secondaryVerticals: { some: { id: v } } }] });
  }
  if (params?.category?.trim()) {
    filters.push({ category: params.category.trim() });
  }
  if (params?.difficulty?.trim()) {
    filters.push({ difficulty: params.difficulty.trim() });
  }
  if (params?.tag?.trim()) {
    filters.push({ tags: { some: { slug: params.tag.trim() } } });
  }
  if (params?.ingredient?.trim()) {
    // Scope ingredient matching to recipes & variations the viewer is allowed to read
    // so paid Club/Pro recipe formulas cannot be probed via ingredient filters.
    const allowed = allowedLevels(params.accessLevel ?? "public");
    filters.push({
      accessLevel: { in: allowed },
      variations: {
        some: {
          published: true,
          accessLevel: { in: allowed },
          items: { some: { ingredientId: params.ingredient.trim() } },
        },
      },
    });
  }
  if (params?.q?.trim()) {
    const q = params.q.trim();
    filters.push({
      OR: [
        { slug: { contains: q, mode: "insensitive" } },
        { titleFa: { contains: q, mode: "insensitive" } },
        { titleEn: { contains: q, mode: "insensitive" } },
        { descriptionFa: { contains: q, mode: "insensitive" } },
        { descriptionEn: { contains: q, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.RecipeWhereInput = {
    published: true,
    ...PUBLIC_APPROVAL,
    ...PUBLIC_RECIPE_HAS_VARIATION,
    ...(filters.length > 0 ? { AND: filters } : {}),
  };

  const orderBy: Prisma.RecipeOrderByWithRelationInput[] =
    params?.sort === "featured"
      ? [{ featured: "desc" }, { createdAt: "desc" }, { id: "desc" }]
      : params?.sort === "quickest"
        ? [{ prepMin: "asc" }, { cookMin: "asc" }, { id: "asc" }]
        : params?.sort === "az"
          ? [{ titleEn: "asc" }, { id: "asc" }]
          : [{ createdAt: "desc" }, { id: "desc" }];

  const [rows, total] = await Promise.all([
    db.recipe.findMany({
      where,
      orderBy,
      skip,
      take: pageSize,
      select: {
        slug: true,
        titleFa: true,
        titleEn: true,
        verticalId: true,
        category: true,
        difficulty: true,
        prepMin: true,
        cookMin: true,
        descriptionFa: true,
        descriptionEn: true,
        image: true,
        tags: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { slug: true } },
        ...PARTNER_PUBLIC_INCLUDE,
        variations: { where: { published: true }, select: { id: true } },
      },
    }),
    db.recipe.count({ where }),
  ]);

  const items: RecipeCardSummary[] = rows.map((row) => ({
    slug: row.slug,
    title_fa: row.titleFa,
    title_en: row.titleEn,
    vertical: row.verticalId,
    category: row.category ?? "",
    difficulty: row.difficulty as Difficulty,
    prep_min: row.prepMin,
    cook_min: row.cookMin,
    description_fa: row.descriptionFa,
    description_en: row.descriptionEn,
    image: row.image,
    tags: row.tags.map((t) => t.slug),
    ...(row.partner ? { partner: { name: row.partner.businessName, slug: row.partner.slug } } : {}),
    variationCount: row.variations.length,
  }));

  return {
    items,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** SQL-paginated articles query (catalog projection without body blocks). */
export async function queryPublicArticlesPage(params?: {
  page?: number;
  pageSize?: number;
  vertical?: string;
  tag?: string;
  q?: string;
  accessLevel?: ContentAccessLevel;
}): Promise<PaginatedResult<Article>> {
  const { page, pageSize, skip } = clampPageParams(params?.page, params?.pageSize, 24);
  const filters: Prisma.ArticleWhereInput[] = [];

  if (params?.vertical?.trim()) filters.push({ verticalId: params.vertical.trim() });
  if (params?.tag?.trim()) filters.push({ tags: { some: { slug: params.tag.trim() } } });
  if (params?.q?.trim()) {
    const q = params.q.trim();
    filters.push({
      OR: [
        { slug: { contains: q, mode: "insensitive" } },
        { titleFa: { contains: q, mode: "insensitive" } },
        { titleEn: { contains: q, mode: "insensitive" } },
        { excerptFa: { contains: q, mode: "insensitive" } },
        { excerptEn: { contains: q, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.ArticleWhereInput = {
    published: true,
    ...(filters.length > 0 ? { AND: filters } : {}),
  };

  const [rows, total] = await Promise.all([
    db.article.findMany({
      where,
      orderBy: [{ publishDate: "desc" }, { id: "desc" }],
      skip,
      take: pageSize,
      select: CATALOG_ARTICLE_SELECT,
    }),
    db.article.count({ where }),
  ]);

  const accessLevel = params?.accessLevel ?? "public";
  return {
    items: rows.map((row) => projectCatalogArticle(row, accessLevel)),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** SQL-paginated products query (catalog projection). */
export async function queryPublicProductsPage(params?: {
  page?: number;
  pageSize?: number;
  vertical?: string;
  tag?: string;
  inStockOnly?: boolean;
  q?: string;
}): Promise<PaginatedResult<Product>> {
  const { page, pageSize, skip } = clampPageParams(params?.page, params?.pageSize, 24);
  const filters: Prisma.ProductWhereInput[] = [];

  if (params?.vertical?.trim()) filters.push({ verticalId: params.vertical.trim() });
  if (params?.tag?.trim()) filters.push({ tags: { some: { slug: params.tag.trim() } } });
  if (params?.inStockOnly) filters.push({ inStock: true });
  if (params?.q?.trim()) {
    const q = params.q.trim();
    filters.push({
      OR: [
        { slug: { contains: q, mode: "insensitive" } },
        { nameFa: { contains: q, mode: "insensitive" } },
        { nameEn: { contains: q, mode: "insensitive" } },
        { blurbFa: { contains: q, mode: "insensitive" } },
        { blurbEn: { contains: q, mode: "insensitive" } },
      ],
    });
  }

  const where: Prisma.ProductWhereInput = {
    published: true,
    ...PUBLIC_APPROVAL,
    ...(filters.length > 0 ? { AND: filters } : {}),
  };

  const [rows, total] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip,
      take: pageSize,
      include: FULL_PRODUCT_INCLUDE,
    }),
    db.product.count({ where }),
  ]);

  return {
    items: rows.map(projectCatalogProduct),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
