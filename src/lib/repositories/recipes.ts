import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { revalidateContent } from "@/lib/revalidate-content";
import { defaultMeasureMode } from "@/lib/units";
import { pruneDefaultGroups } from "@/lib/schemas/ingredient";
import { INGREDIENT_GROUP_VOCAB } from "@/lib/admin/vertical-builders";
import { isRecipePublished, recipePublishBlockers } from "@/lib/recipe-publish-gate";
import { sanitizeGuidedSteps } from "@/lib/schemas/content-json";
import { registryPickerScope } from "@/lib/registry-picker-scope";
import { sanitizeRelatedToolIds } from "@/lib/tools/calculator-registry";

/**
 * Admin repository — RECIPES (R4b-1). The ONLY module touching Recipe /
 * RecipeVariation / FormulaItem for the admin surface. APIs and server
 * components import from here — no Prisma outside the repository layer.
 *
 * Neon lessons applied: every interactive transaction gets explicit
 * { maxWait, timeout } (default 5s dies on Neon RTT — P2028).
 *
 * PUBLISH SEMANTICS:
 *  - `published` is the OR of the two locale publication statuses, so the
 *    master flag can never hide a still-published locale or expose both
 *    locales after both are unpublished.
 *  - Public data projections additionally filter variations by `published`;
 *    editorial preview and admin projections deliberately use separate paths.
 *  - Every publication entry point calls the shared persisted-data gate before
 *    exposing a locale publicly.
 */

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type AdminRecipeListItem = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  verticalId: string;
  verticalNameFa: string;
  verticalNameEn: string;
  statusFa: string;
  statusEn: string;
  published: boolean;
  featured: boolean;
  variationCount: number;
  updatedAt: string;
  /** Rail E9 — stored nutritionJson.calories (per serving), null when unset */
  calories: number | null;
};

export type AdminFormulaRow = {
  ingredientId: string;
  bakersPct: number;
  isFlour: boolean;
  isWater: boolean;
  /** UNIFIED QUANTITY MODEL — measurement unit ("g" default for legacy rows) */
  unit: string;
  ingredient?: {
    id: string;
    nameFa: string;
    nameEn: string;
    type: string;
    waterFactor: number;
    /** R2b-2 — vocabulary-pruned per-vertical builder groups (ONT1 data) */
    defaultGroups: Record<string, string>;
    /** R2b-3 — registry density (g/ml) for the kitchen Σ-WEIGHT conversion */
    densityGperMl?: number | null;
    cupWeightG?: number | null;
    pieceWeightG?: number | null;
    /** R2b-4 — per-100g nutrition facts (null until ONT3) + EU-14 tag slugs */
    caloriesPer100g?: number | null;
    proteinPer100g?: number | null;
    carbsPer100g?: number | null;
    fatPer100g?: number | null;
    tagSlugs?: string[];
    /** tag slugs whose Tag.group is "allergen" — server-side EU-14 class */
    allergenTagSlugs?: string[];
    /** R2b-6 — worlds; empty = uncurated sandbox ingredient (needs mapping) */
    verticalIds?: string[];
  };
};

export type AdminStepBlock = {
  text_fa: string;
  text_en: string;
  image?: string;
  timer_min?: number;
  mode_stage?:
    | "prep" | "heat" | "cook" | "rest" | "serve"
    | "mix" | "ferment" | "shape" | "proof" | "preheat" | "bake" | "cool"
    | "bloom" | "pour" | "steep" | "finish"
    | "build" | "shake" | "stir" | "blend" | "strain" | "garnish";
  pixel_scene?: import("@/lib/schemas/content-json").PixelSceneValue;
  duration_seconds?: number;
  water_add_g?: number;
  is_pro_tip?: boolean;
  access_level?: "public" | "club" | "pro";
};

export type AdminVariation = {
  servings?: number | null;
  id: string;
  authorId?: string | null;
  slug: string;
  nameFa: string;
  nameEn: string;
  difficulty?: "easy" | "medium" | "advanced" | "professional" | null;
  source: string;
  videoUrl?: string | null;
  targetPieces: number;
  targetWeightPerPieceG: number;
  fermentType: string;
  fermentHours: number;
  fermentTempC: number;
  steps: AdminStepBlock[];
  published: boolean;
  isPro: boolean;
  accessLevel?: "public" | "club" | "pro";
  statusFa: string;
  statusEn: string;
  proNotesFa: string | null;
  proNotesEn: string | null;
  prefermentType: string | null;
  prefermentFlourPct: number | null;
  prefermentHydrationPct: number | null;
  prefermentYeastPct: number | null;
  starterHydrationPct: number | null;
  topping: unknown;
  bakingProfile: unknown;
  relatedArticleIds?: string[];
  relatedProductIds?: string[];
  relatedToolIds?: string[];
  /** UNIFIED QUANTITY MODEL — "bakers" default keeps legacy rows unchanged */
  measureMode: "bakers" | "standard" | "ratio";
  ratioLabel: string | null;
  formula: AdminFormulaRow[];
  updatedAt: string;
};

export type AdminRecipeFull = {
  secondaryVerticalIds?: string[];
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  descriptionFa: string;
  descriptionEn: string;
  storyFa: string[];
  storyEn: string[];
  image: string;
  verticalId: string;
  category: string | null;
  difficulty: string;
  prepMin: number;
  cookMin: number;
  /// PHASE 1.2 — extended recipe fields (nutritionJson/equipmentJson/tipsJson
  /// arrive as raw Json; the editor client parses defensively)
  servings: number;
  showFormulaCalculator: boolean;
  nutritionJson: unknown;
  equipmentJson: unknown;
  tipsJson: unknown;
  /// T1 — rich content (raw Json; editor client parses defensively)
  restMin: number | null;
  videoUrl: string | null;
  faqJson: unknown;
  scheduleJson: unknown;
  careJson: unknown;
  /// R1/P3 — vertical builder columns (raw Json; editor parses defensively)
  troubleshootingJson: unknown;
  tempGuideJson: unknown;
  substitutionsJson: unknown;
  brewParamsJson: unknown;
  serveParamsJson: unknown;
  safetyFa: string | null;
  safetyEn: string | null;
  whyWorksFa: string | null;
  whyWorksEn: string | null;
  featured: boolean;
  published: boolean;
  isPro: boolean;
  accessLevel?: "public" | "club" | "pro";
  statusFa: string;
  statusEn: string;
  tagSlugs: string[];
  relatedRecipeIds: string[];
  relatedArticleIds: string[];
  relatedProductIds: string[];
  relatedToolIds: string[];
  metaTitleFa: string | null;
  metaTitleEn: string | null;
  metaDescriptionFa: string | null;
  metaDescriptionEn: string | null;
  /// C1 — current author linkage (null = unattributed)
  authorId: string | null;
  variations: AdminVariation[];
  createdAt: string;
  updatedAt: string;
};

const TX_OPTS = { maxWait: 30_000, timeout: 120_000 } as const;
type TxClient = Prisma.TransactionClient;

const PUBLISH_GATE_SELECT = {
  titleFa: true,
  titleEn: true,
  servings: true,
  variations: {
    where: { published: true },
    select: {
      measureMode: true,
      targetPieces: true,
      targetWeightPerPieceG: true,
      steps: true,
      items: { select: { bakersPct: true, isFlour: true, unit: true } },
    },
  },
} satisfies Prisma.RecipeSelect;

type RecipePublishClient = Pick<Prisma.TransactionClient, "recipe">;

/** Keep product → recipe reverse links in sync when the recipe editor owns the edit. */
async function syncRecipeProductLinks(
  tx: TxClient,
  oldRecipeSlug: string,
  newRecipeSlug: string,
  productRefs: string[],
) {
  const [products, existingBacklinks] = await Promise.all([
    productRefs.length
      ? tx.product.findMany({
          where: { OR: [{ slug: { in: productRefs } }, { id: { in: productRefs } }] },
          select: { id: true, slug: true, relatedRecipeIds: true },
        })
      : Promise.resolve([] as Array<{ id: string; slug: string; relatedRecipeIds: unknown }>),
    tx.product.findMany({
      where: {
        OR: [
          { relatedRecipeIds: { array_contains: oldRecipeSlug } },
          ...(newRecipeSlug !== oldRecipeSlug
            ? [{ relatedRecipeIds: { array_contains: newRecipeSlug } }]
            : []),
        ],
      },
      select: { id: true, slug: true, relatedRecipeIds: true },
    }),
  ]);
  const selectedIds = new Set(products.map((product) => product.id));
  const affected = new Map([...existingBacklinks, ...products].map((product) => [product.id, product]));

  const updates: Promise<unknown>[] = [];
  for (const product of affected.values()) {
    const current = (product.relatedRecipeIds as string[] | null) ?? [];
    let next = [...new Set(current.map((slug) => slug === oldRecipeSlug ? newRecipeSlug : slug))];
    if (selectedIds.has(product.id)) {
      if (!next.includes(newRecipeSlug)) next = [...next, newRecipeSlug];
    } else {
      next = next.filter((slug) => slug !== oldRecipeSlug && slug !== newRecipeSlug);
    }
    if (next.length !== current.length || next.some((slug, index) => slug !== current[index])) {
      updates.push(tx.product.update({ where: { id: product.id }, data: { relatedRecipeIds: next } }));
    }
  }
  if (updates.length) await Promise.all(updates);
}

async function getRecipePublishBlockersWith(
  client: RecipePublishClient,
  id: string,
): Promise<string[] | null> {
  const row = await client.recipe.findUnique({ where: { id }, select: PUBLISH_GATE_SELECT });
  if (!row) return null;
  return recipePublishBlockers({
    titleFa: row.titleFa,
    titleEn: row.titleEn,
    servings: row.servings,
    variations: row.variations.map((variation) => ({
      measureMode: variation.measureMode,
      targetPieces: variation.targetPieces,
      targetWeightPerPieceG: variation.targetWeightPerPieceG,
      steps: Array.isArray(variation.steps)
        ? (variation.steps as unknown as { text_fa?: unknown; text_en?: unknown }[])
        : [],
      formula: variation.items,
    })),
  });
}

export async function getRecipePublishBlockers(id: string): Promise<string[] | null> {
  return getRecipePublishBlockersWith(db, id);
}

export async function assertRecipePublishable(client: RecipePublishClient, id: string): Promise<void> {
  const blockers = await getRecipePublishBlockersWith(client, id);
  if (blockers === null) throw new Error("recipe_not_found");
  if (blockers.length) throw new Error("publish_incomplete");
}

async function reapproveCreatorEdit(tx: Prisma.TransactionClient, recipeId: string): Promise<void> {
  const current = await tx.recipe.findUnique({ where: { id: recipeId }, select: { approvalStatus: true } });
  if (current?.approvalStatus === "approved") {
    await tx.recipe.update({
      where: { id: recipeId },
      data: { approvalStatus: "pending", published: false, statusFa: "draft", statusEn: "draft" },
    });
  }
}

/* ------------------------------------------------------------------ */
/* T1 — auto hydration tagging (bakers-mode formula saves)             */
/*                                                                     */
/* hydration = ΣwaterPct / ΣflourPct × 100 (bakersPct IS grams per     */
/* 100g flour, so the ratio equals the gram ratio). Non-bakers mode    */
/* or missing flour/water rows leave the family untouched. The         */
/* matching hydration-group tag replaces any other hydration tag on    */
/* the RECIPE FAMILY (m2m + ordered tagSlugs JSON kept in sync).       */
/*                                                                     */
/* R1 GUARD — hydration bands are BAKERY/PASTRY vocabulary. A family  */
/* outside those verticals never gains a hyd-* tag, even if someone    */
/* flips it into bakers mode. (data_repairs purged historical hits.)   */
/* ------------------------------------------------------------------ */

const HYD_GROUP = "hydration";

function hydrationBandSlug(hydration: number): string | null {
  if (!Number.isFinite(hydration) || hydration <= 0) return null;
  if (hydration < 60) return "hyd-under-60";
  if (hydration < 65) return "hyd-60-64";
  if (hydration < 70) return "hyd-65-69";
  return "hyd-70-plus";
}

type FormulaTx = Prisma.TransactionClient;

async function syncHydrationTag(
  tx: FormulaTx,
  variationId: string,
  rows: { ingredientId: string; bakersPct: number; isFlour: boolean; isWater: boolean }[],
  measureMode: string | null | undefined,
): Promise<void> {
  if (measureMode !== "bakers") return; // bakers mode only
  const flourPct = rows.filter((r) => r.isFlour).reduce((s, r) => s + r.bakersPct, 0);
  const waterPct = rows.filter((r) => r.isWater).reduce((s, r) => s + r.bakersPct, 0);
  if (flourPct <= 0 || waterPct <= 0) return; // missing flour/water → untouched
  const targetSlug = hydrationBandSlug((waterPct / flourPct) * 100);
  if (!targetSlug) return;

  const variation = await tx.recipeVariation.findUnique({
    where: { id: variationId },
    select: {
      recipeId: true,
      recipe: { select: { verticalId: true, tagSlugs: true } },
    },
  });
  if (!variation) return;
  /* R1 — vertical gate: only bakery/pastry families carry hydration bands. */
  const family = variation.recipe;
  if (family.verticalId !== "bakery" && family.verticalId !== "pastry") return;
  const hydTags = await tx.tag.findMany({
    where: { group: HYD_GROUP },
    select: { id: true, slug: true },
  });
  const target = hydTags.find((t) => t.slug === targetSlug);
  if (!target) return; // seed missing → skip silently, formula still saves

  const hydIds = hydTags.map((t) => t.id);
  // keep the ORDERED tagSlugs chip list in sync in the same UPDATE call
  const oldSlugs = Array.isArray(family.tagSlugs) ? (family.tagSlugs as unknown[]) : [];
  const hydSlugSet = new Set(hydTags.map((t) => t.slug));
  const kept = oldSlugs.filter((s): s is string => typeof s === "string" && !hydSlugSet.has(s));
  await tx.recipe.update({
    where: { id: variation.recipeId },
    data: {
      tags: {
        disconnect: hydIds.filter((id) => id !== target.id).map((id) => ({ id })),
        connect: { id: target.id },
      },
      tagSlugs: kept.includes(targetSlug) ? kept : [...kept, targetSlug],
    },
  });
}

/* ------------------------------------------------------------------ */
/* Slug helpers                                                        */
/* ------------------------------------------------------------------ */

export function slugifyEn(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

export async function isSlugTaken(slug: string, excludeId?: string): Promise<boolean> {
  const row = await db.recipe.findUnique({ where: { slug }, select: { id: true } });
  return !!row && row.id !== excludeId;
}

/** Auto-gen from EN title; appends -2, -3 … until free. */
export async function suggestRecipeSlug(titleEn: string): Promise<string> {
  const base = slugifyEn(titleEn) || "recipe";
  let candidate = base;
  let n = 2;
  while (await isSlugTaken(candidate)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

/* ------------------------------------------------------------------ */
/* List                                                                */
/* ------------------------------------------------------------------ */

export async function listAdminRecipes(opts: {
  q?: string;
  verticalId?: string;
  page?: number;
  pageSize?: number;
  /** I2 — scope to one author (influencer list); omitted = all rows. */
  authorId?: string;
}): Promise<{ items: AdminRecipeListItem[]; total: number }> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(50, Math.max(10, opts.pageSize ?? 20));
  const q = opts.q?.trim();

  const where = {
    ...(opts.authorId ? { authorId: opts.authorId } : {}),
    ...(q
      ? {
          OR: [
            { titleFa: { contains: q, mode: "insensitive" as const } },
            { titleEn: { contains: q, mode: "insensitive" as const } },
            { slug: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(opts.verticalId ? { verticalId: opts.verticalId } : {}),
  };

  const [rows, total] = await Promise.all([
    db.recipe.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        slug: true,
        titleFa: true,
        titleEn: true,
        verticalId: true,
        statusFa: true,
        statusEn: true,
        published: true,
        featured: true,
        updatedAt: true,
        nutritionJson: true,
        vertical: { select: { nameFa: true, nameEn: true } },
        _count: { select: { variations: true } },
      },
    }),
    db.recipe.count({ where }),
  ]);

  return {
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      titleFa: r.titleFa,
      titleEn: r.titleEn,
      verticalId: r.verticalId,
      verticalNameFa: r.vertical.nameFa,
      verticalNameEn: r.vertical.nameEn,
      statusFa: r.statusFa,
      statusEn: r.statusEn,
      published: r.published,
      featured: r.featured,
      variationCount: r._count.variations,
      updatedAt: r.updatedAt.toISOString(),
      /* Rail E9 — cheap scalar (same query): stored calorie value only, no
         formula walk. Honest null when the row carries no nutritionJson. */
      calories: readStoredCalories(r.nutritionJson),
    })),
    total,
  };
}

/* I2 — CREATOR scoped list (one query; stats derived from it by the page). */
export type CreatorRecipeListItem = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  image: string;
  published: boolean;
  approvalStatus: string;
  updatedAt: string;
};

export async function listCreatorRecipes(authorId: string): Promise<CreatorRecipeListItem[]> {
  const rows = await db.recipe.findMany({
    where: { authorId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      titleFa: true,
      titleEn: true,
      image: true,
      published: true,
      approvalStatus: true,
      updatedAt: true,
    },
  });
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

/**
 * I3 — a creator's PUBLIC recipes: published AND approved only (drafts,
 * awaiting-approval and rejected rows never leak to the public profile).
 * Ordered updatedAt DESC; one query.
 */
export type PublishedAuthorRecipe = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  image: string;
  verticalId: string;
  updatedAt: string;
};

export async function getPublishedRecipesByAuthor(authorId: string): Promise<PublishedAuthorRecipe[]> {
  const rows = await db.recipe.findMany({
    where: {
      published: true,
      approvalStatus: "approved",
      variations: { some: { authorId, published: true } },
    },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      slug: true,
      titleFa: true,
      titleEn: true,
      image: true,
      verticalId: true,
      updatedAt: true,
    },
  });
  return rows.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }));
}

/**
 * I2 — an author (influencer) pushes a draft/rejected recipe into the admin
 * approval queue. Publishing itself is admin/editor work; this only changes
 * the moderation state.
 */
export async function submitRecipeForApproval(id: string): Promise<boolean> {
  try {
    await db.recipe.update({ where: { id }, data: { approvalStatus: "pending" } });
  } catch {
    return false;
  }
  revalidateContent();
  return true;
}

/** Rail E9 — the stored per-serving calorie value, or null (never fabricated). */
function readStoredCalories(json: unknown): number | null {
  if (!json || typeof json !== "object") return null;
  const rec = json as Record<string, unknown>;
  const raw = rec.calories ?? rec.kcal;
  return typeof raw === "number" && Number.isFinite(raw) ? raw : null;
}

/* ------------------------------------------------------------------ */
/* Read full (editor)                                                  */
/* ------------------------------------------------------------------ */

function readSteps(raw: unknown): AdminStepBlock[] {
  return sanitizeGuidedSteps(raw) as AdminStepBlock[];
}

const ADMIN_VARIATION_INCLUDE = {
  items: {
    orderBy: { order: "asc" as const },
    include: {
      ingredient: {
        select: {
          id: true,
          nameFa: true,
          nameEn: true,
          type: true,
          waterFactor: true,
          // R2b-2 — the pastry builder's GROUP chip + ratio readouts
          // resolve from the curated per-vertical defaults
          defaultGroupJson: true,
          // R2b-3 — the kitchen Σ-WEIGHT rule reads this density
          densityGperMl: true,
          cupWeightG: true,
          pieceWeightG: true,
          // R2b-4 — clinical macro math + EU-14 allergen alerts
          caloriesPer100g: true,
          proteinPer100g: true,
          carbsPer100g: true,
          fatPer100g: true,
          // group rides so the EU-14 class is decided server-side
          tags: { select: { slug: true, group: true } },
          // R2b-6 — sandbox derivation: an uncurated ingredient
          // belongs to no world (needs mapping, ONT3b promotes)
          verticals: { select: { id: true } },
        },
      },
    },
  },
} satisfies Prisma.RecipeVariationInclude;

const ADMIN_RECIPE_INCLUDE = {
  secondaryVerticals: { select: { id: true } },
  variations: {
    orderBy: { createdAt: "asc" as const },
    include: ADMIN_VARIATION_INCLUDE,
  },
  tags: { select: { slug: true } },
  author: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.RecipeInclude;

function mapAdminVariation(
  v: Prisma.RecipeVariationGetPayload<{ include: typeof ADMIN_VARIATION_INCLUDE }>,
): AdminVariation {
  return {
    authorId: v.authorId,
    id: v.id,
    slug: v.slug,
    nameFa: v.nameFa,
    nameEn: v.nameEn,
    difficulty: ["easy", "medium", "advanced", "professional"].includes(v.difficulty ?? "")
      ? v.difficulty as AdminVariation["difficulty"]
      : null,
    servings: v.servings,
    source: v.source,
    videoUrl: v.videoUrl ?? null,
    targetPieces: v.targetPieces,
    targetWeightPerPieceG: v.targetWeightPerPieceG,
    fermentType: v.fermentType,
    fermentHours: v.fermentHours,
    fermentTempC: v.fermentTempC,
    steps: readSteps(v.steps),
    published: v.published,
    isPro: v.isPro,
    accessLevel: v.accessLevel === "club" || v.accessLevel === "pro" ? v.accessLevel : "public",
    statusFa: v.statusFa,
    statusEn: v.statusEn,
    proNotesFa: v.proNotesFa,
    proNotesEn: v.proNotesEn,
    prefermentType: v.prefermentType,
    prefermentFlourPct: v.prefermentFlourPct,
    prefermentHydrationPct: v.prefermentHydrationPct,
    prefermentYeastPct: v.prefermentYeastPct,
    starterHydrationPct: v.starterHydrationPct,
    topping: v.toppingJson ?? null,
    bakingProfile: v.bakingProfileJson ?? null,
    relatedArticleIds: (v.relatedArticleIds as string[] | null) ?? [],
    relatedProductIds: (v.relatedProductIds as string[] | null) ?? [],
    relatedToolIds: (v.relatedToolIds as string[] | null) ?? [],
    // UNIFIED QUANTITY MODEL — legacy rows predate the columns → defaults;
    // unknown values normalize back to "bakers"
    measureMode: (["bakers", "standard", "ratio"].includes(v.measureMode)
      ? v.measureMode
      : "bakers") as AdminVariation["measureMode"],
    ratioLabel: v.ratioLabel ?? null,
    formula: v.items.map((it) => ({
      ingredientId: it.ingredientId,
      bakersPct: it.bakersPct,
      isFlour: it.isFlour,
      isWater: it.isWater,
      unit: it.unit,
      ingredient: {
        id: it.ingredient.id,
        nameFa: it.ingredient.nameFa,
        nameEn: it.ingredient.nameEn,
        type: it.ingredient.type,
        waterFactor: it.ingredient.waterFactor,
        densityGperMl: it.ingredient.densityGperMl,
        cupWeightG: it.ingredient.cupWeightG,
        pieceWeightG: it.ingredient.pieceWeightG,
        caloriesPer100g: it.ingredient.caloriesPer100g,
        proteinPer100g: it.ingredient.proteinPer100g,
        carbsPer100g: it.ingredient.carbsPer100g,
        fatPer100g: it.ingredient.fatPer100g,
        tagSlugs: it.ingredient.tags.map((t) => t.slug),
        allergenTagSlugs: it.ingredient.tags
          .filter((t) => t.group === "allergen")
          .map((t) => t.slug),
        // R2b-6 — sandbox badge derives from world membership (pure)
        verticalIds: it.ingredient.verticals.map((v) => v.id).sort(),
        defaultGroups: pruneDefaultGroups(
          it.ingredient.defaultGroupJson ?? {},
          INGREDIENT_GROUP_VOCAB,
        ),
      },
    })),
    updatedAt: v.updatedAt.toISOString(),
  };
}

function mapAdminRecipeFull(
  r: Prisma.RecipeGetPayload<{ include: typeof ADMIN_RECIPE_INCLUDE }>,
): AdminRecipeFull {
  return {
    id: r.id,
    slug: r.slug,
    titleFa: r.titleFa,
    titleEn: r.titleEn,
    descriptionFa: r.descriptionFa,
    descriptionEn: r.descriptionEn,
    storyFa: (r.storyFa as string[]) ?? [],
    storyEn: (r.storyEn as string[]) ?? [],
    image: r.image,
    verticalId: r.verticalId,
    secondaryVerticalIds: r.secondaryVerticals.map((vertical) => vertical.id),
    category: r.category,
    difficulty: r.difficulty,
    prepMin: r.prepMin,
    cookMin: r.cookMin,
    servings: r.servings,
    showFormulaCalculator: r.showFormulaCalculator,
    nutritionJson: r.nutritionJson ?? null,
    equipmentJson: r.equipmentJson ?? null,
    tipsJson: r.tipsJson ?? null,
    restMin: r.restMin,
    videoUrl: r.videoUrl,
    faqJson: r.faqJson ?? null,
    scheduleJson: r.scheduleJson ?? null,
    careJson: r.careJson ?? null,
    troubleshootingJson: r.troubleshootingJson ?? null,
    tempGuideJson: r.tempGuideJson ?? null,
    substitutionsJson: r.substitutionsJson ?? null,
    brewParamsJson: r.brewParamsJson ?? null,
    serveParamsJson: r.serveParamsJson ?? null,
    safetyFa: r.safetyFa,
    safetyEn: r.safetyEn,
    whyWorksFa: r.whyWorksFa,
    whyWorksEn: r.whyWorksEn,
    featured: r.featured,
    published: r.published,
    isPro: r.isPro,
    accessLevel: r.accessLevel === "club" || r.accessLevel === "pro" ? r.accessLevel : "public",
    statusFa: r.statusFa,
    statusEn: r.statusEn,
    tagSlugs: (r.tagSlugs as string[] | null) ?? r.tags.map((t) => t.slug),
    relatedRecipeIds: (r.relatedRecipeIds as string[]) ?? [],
    relatedArticleIds: (r.relatedArticleIds as string[]) ?? [],
    relatedProductIds: (r.relatedProductIds as string[]) ?? [],
    relatedToolIds: (r.relatedToolIds as string[] | null) ?? [],
    metaTitleFa: r.metaTitleFa,
    metaTitleEn: r.metaTitleEn,
    metaDescriptionFa: r.metaDescriptionFa,
    metaDescriptionEn: r.metaDescriptionEn,
    authorId: r.authorId,
    variations: r.variations.map(mapAdminVariation),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function getAdminRecipe(id: string): Promise<AdminRecipeFull | null> {
  const r = await db.recipe.findUnique({
    where: { id },
    include: ADMIN_RECIPE_INCLUDE,
  });
  return r ? mapAdminRecipeFull(r) : null;
}

/* ------------------------------------------------------------------ */
/* Create                                                              */
/* ------------------------------------------------------------------ */

export async function createAdminRecipe(input: {
  servings?: number;
  showFormulaCalculator?: boolean;
  secondaryVerticalIds?: string[];
  titleFa: string;
  titleEn: string;
  verticalId: string;
  slug?: string;
  relatedToolIds?: string[];
  /** I2 — the author; influencers are forced to their own id by the route. */
  authorId?: string | null;
}): Promise<{ id: string; slug: string }> {
  const slug = input.slug?.trim()
    ? await (async () => {
        const wanted = slugifyEn(input.slug!);
        if (!wanted) return suggestRecipeSlug(input.titleEn);
        if (await isSlugTaken(wanted)) throw new Error("slug_taken");
        return wanted;
      })()
    : await suggestRecipeSlug(input.titleEn);

  const recipe = await db.recipe.create({
    data: {
      slug,
      titleFa: input.titleFa.trim(),
      titleEn: input.titleEn.trim(),
      // honest empty defaults — the editor fills the rest
      descriptionFa: "",
      descriptionEn: "",
      storyFa: [],
      storyEn: [],
      image: "",
      verticalId: input.verticalId,
      servings: input.servings ?? 4,
      showFormulaCalculator: input.showFormulaCalculator ?? true,
      secondaryVerticals: { connect: [...new Set(input.secondaryVerticalIds ?? [])].filter((id) => id !== input.verticalId).map((id) => ({ id })) },
      difficulty: "easy",
      prepMin: 0,
      cookMin: 0,
      published: false, // drafts NEVER start public
      statusFa: "draft",
      statusEn: "draft",
      authorId: input.authorId ?? null,
      relatedRecipeIds: [],
      relatedArticleIds: [],
      relatedProductIds: [],
      relatedToolIds: sanitizeRelatedToolIds(input.relatedToolIds),
    },
    select: { id: true, slug: true },
  });
  return recipe;
}

/* ------------------------------------------------------------------ */
/* I5 — CREATOR WIZARD create (recipe + default variation + formula)    */
/* ------------------------------------------------------------------ */

export type CreatorRecipeInput = {
  servings?: number;
  showFormulaCalculator?: boolean;
  secondaryVerticalIds?: string[];
  titleFa: string;
  titleEn: string;
  verticalId: string;
  slug?: string;
  authorId: string;
  descriptionFa?: string;
  descriptionEn?: string;
  image?: string;
  approvalStatus?: string;
  relatedToolIds?: string[];
  ingredients: { ingredientId: string; amount: number; unit: string }[];
  steps: { text_fa: string; text_en: string; image?: string }[];
};

/**
 * I5 — create a full recipe from the simplified creator wizard in ONE
 * transaction: the Recipe, a single default "Classic" variation holding the
 * wizard's steps (standard measure mode), and the ingredient rows. No
 * baker's %, no hydration — just amounts + units. `approvalStatus` defaults
 * to "pending" (the wizard submits for review).
 */
export async function createCreatorRecipe(input: CreatorRecipeInput): Promise<{ id: string; slug: string }> {
  const slug = input.slug?.trim()
    ? await (async () => {
        const wanted = slugifyEn(input.slug!);
        if (!wanted) return suggestRecipeSlug(input.titleEn);
        if (await isSlugTaken(wanted)) throw new Error("slug_taken");
        return wanted;
      })()
    : await suggestRecipeSlug(input.titleEn);

  /* is_flour / is_water derive from the registry type (one source of truth) */
  const ingredientIds = [...new Set(input.ingredients.map((i) => i.ingredientId))];
  const rows = ingredientIds.length
    ? await db.ingredient.findMany({
        where: { id: { in: ingredientIds } },
        select: { id: true, type: true },
      })
    : [];
  const typeById = new Map(rows.map((r) => [r.id, r.type]));

  return db.$transaction(async (tx) => {
    const recipe = await tx.recipe.create({
      data: {
        slug,
        titleFa: input.titleFa.trim(),
        titleEn: input.titleEn.trim(),
        descriptionFa: input.descriptionFa?.trim() ?? "",
        descriptionEn: input.descriptionEn?.trim() ?? "",
        storyFa: [],
        storyEn: [],
        image: input.image ?? "",
        verticalId: input.verticalId,
        servings: input.servings ?? 4,
        showFormulaCalculator: input.showFormulaCalculator ?? true,
        secondaryVerticals: { connect: [...new Set(input.secondaryVerticalIds ?? [])].filter((id) => id !== input.verticalId).map((id) => ({ id })) },
        difficulty: "easy",
        prepMin: 0,
        cookMin: 0,
        published: false,
        statusFa: "draft",
        statusEn: "draft",
        approvalStatus: input.approvalStatus ?? "pending",
        authorId: input.authorId,
        relatedRecipeIds: [],
        relatedArticleIds: [],
        relatedProductIds: [],
        relatedToolIds: sanitizeRelatedToolIds(input.relatedToolIds),
      },
      select: { id: true, slug: true },
    });

    const variation = await tx.recipeVariation.create({
      data: {
        recipeId: recipe.id,
        authorId: input.authorId,
        servings: input.servings ?? 4,
        slug: "classic",
        nameFa: "اصلی",
        nameEn: "Classic",
        source: "creator-wizard",
        targetPieces: 1,
        targetWeightPerPieceG: 100,
        fermentType: "room",
        fermentHours: 0,
        fermentTempC: 22,
        steps: input.steps,
        published: true,
        statusFa: "published",
        statusEn: "published",
        measureMode: "standard",
      },
      select: { id: true },
    });

    if (input.ingredients.length) {
      await tx.formulaItem.createMany({
        data: input.ingredients.map((row, i) => ({
          variationId: variation.id,
          ingredientId: row.ingredientId,
          bakersPct: row.amount,
          unit: row.unit,
          isFlour: typeById.get(row.ingredientId) === "flour",
          isWater: typeById.get(row.ingredientId) === "water",
          order: i,
        })),
      });
    }

    return recipe;
  });
}

export type RecipeUpdateBase = {
  secondaryVerticalIds?: string[];
  titleFa?: string;
  titleEn?: string;
  descriptionFa?: string;
  descriptionEn?: string;
  storyFa?: string[];
  storyEn?: string[];
  image?: string;
  verticalId?: string;
  category?: string | null;
  difficulty?: string;
  prepMin?: number;
  cookMin?: number;
  /// PHASE 1.2 — extended fields. The Json columns accept plain arrays from
  /// the route layer; updateAdminRecipe maps null → Prisma.DbNull (plain
  /// null is rejected at runtime for nullable Json columns).
  servings?: number;
  showFormulaCalculator?: boolean;
  nutritionJson?: unknown;
  equipmentJson?: unknown;
  tipsJson?: unknown;
  /// T1 — rich content. Json columns accept plain arrays/objects from the
  /// route layer; updateAdminRecipe maps null → Prisma.DbNull.
  restMin?: number | null;
  videoUrl?: string | null;
  faqJson?: unknown;
  scheduleJson?: unknown;
  careJson?: unknown;
  /// R1/P3 — vertical builder columns (null → Prisma.DbNull below)
  troubleshootingJson?: unknown;
  tempGuideJson?: unknown;
  substitutionsJson?: unknown;
  brewParamsJson?: unknown;
  serveParamsJson?: unknown;
  safetyFa?: string | null;
  safetyEn?: string | null;
  whyWorksFa?: string | null;
  whyWorksEn?: string | null;
  featured?: boolean;
  isPro?: boolean;
  accessLevel?: "public" | "club" | "pro";
  /// B3 editor: master visibility flag ONLY (mirrors the B1/B2 toggle
  /// scope — per-locale statuses stay owned by the R4b publish engine).
  published?: boolean;
  /// C1: author attribution (null clears; validated against an authorable
  /// user by the route layer)
  authorId?: string | null;
  tagSlugs?: string[];
  relatedRecipeIds?: string[];
  relatedArticleIds?: string[];
  relatedProductIds?: string[];
  relatedToolIds?: string[];
  slug?: string; // rename — uniqueness enforced
};

export type RecipeSeoFields = {
  metaTitleFa?: string | null;
  metaTitleEn?: string | null;
  metaDescriptionFa?: string | null;
  metaDescriptionEn?: string | null;
};

export type VariationMetaUpdate = {
  servings?: number | null;
  id: string;
  slug?: string;
  nameFa?: string;
  nameEn?: string;
  source?: string;
  targetPieces?: number;
  targetWeightPerPieceG?: number;
  fermentType?: string;
  fermentHours?: number;
  fermentTempC?: number;
  published?: boolean;
  isPro?: boolean;
  accessLevel?: "public" | "club" | "pro";
  proNotesFa?: string | null;
  proNotesEn?: string | null;
  prefermentType?: string | null;
  prefermentFlourPct?: number | null;
  prefermentHydrationPct?: number | null;
  prefermentYeastPct?: number | null;
  starterHydrationPct?: number | null;
  topping?: unknown;
  bakingProfile?: unknown;
  steps?: AdminStepBlock[];
  relatedArticleIds?: string[];
  relatedProductIds?: string[];
  relatedToolIds?: string[];
};

export async function updateAdminRecipe(
  id: string,
  data: {
    base?: RecipeUpdateBase;
    seo?: RecipeSeoFields;
    variations?: VariationMetaUpdate[];
    reapproveOnEdit?: boolean;
  },
): Promise<boolean> {
  const patch: Record<string, unknown> = {};
  if (data.base) {
    Object.assign(patch, data.base);
    delete patch.secondaryVerticalIds;
    if (data.base.relatedToolIds !== undefined) {
      patch.relatedToolIds = sanitizeRelatedToolIds(data.base.relatedToolIds);
    }
    // PHASE 1.2 — nullable Json columns: route sends arrays or null
    // (null = "clear the field"). Plain null is NOT a valid update value
    // for Json? — map to the DbNull sentinel; undefined = not sent.
    for (const key of [
      "nutritionJson",
      "equipmentJson",
      "tipsJson",
      "faqJson",
      "scheduleJson",
      "careJson",
      "troubleshootingJson",
      "tempGuideJson",
      "substitutionsJson",
      "brewParamsJson",
      "serveParamsJson",
    ] as const) {
      if (patch[key] === null) patch[key] = Prisma.DbNull;
      else if (patch[key] === undefined) delete patch[key];
    }
    if (typeof patch.slug === "string") {
      const wanted = slugifyEn(patch.slug);
      if (!wanted) delete patch.slug;
      else {
        if (await isSlugTaken(wanted, id)) throw new Error("slug_taken");
        patch.slug = wanted;
      }
    }
  }
  if (data.seo) Object.assign(patch, data.seo);

  await db.$transaction(
    async (tx) => {
      const needsRecipeLinks = Boolean(
        data.base && (data.base.relatedProductIds !== undefined || typeof patch.slug === "string"),
      );
      const needsSecondaryVerticals =
        data.base?.secondaryVerticalIds !== undefined || data.base?.verticalId !== undefined;
      const variationIds = [...new Set((data.variations ?? []).map((v) => v.id))];

      const [currentRecipe, ownedVariations] = await Promise.all([
        needsRecipeLinks || needsSecondaryVerticals
          ? tx.recipe.findUniqueOrThrow({
              where: { id },
              select: {
                slug: true,
                relatedProductIds: true,
                verticalId: true,
                secondaryVerticals: { select: { id: true } },
              },
            })
          : Promise.resolve(null),
        variationIds.length > 0
          ? tx.recipeVariation.findMany({
              where: { id: { in: variationIds }, recipeId: id },
              select: { id: true },
            })
          : Promise.resolve([] as Array<{ id: string }>),
      ]);

      if (variationIds.length > 0 && ownedVariations.length !== variationIds.length) {
        throw new Error("foreign_variation");
      }

      const recipeUpdateData: Record<string, unknown> = { ...patch };
      if (needsSecondaryVerticals && currentRecipe) {
        const primary = data.base?.verticalId ?? currentRecipe.verticalId;
        const ids = [
          ...new Set(data.base?.secondaryVerticalIds ?? currentRecipe.secondaryVerticals.map((vertical) => vertical.id)),
        ].filter((value) => value !== primary);
        const valid = ids.length ? await tx.vertical.count({ where: { id: { in: ids } } }) : 0;
        if (valid !== ids.length) throw new Error("invalid_vertical");
        recipeUpdateData.secondaryVerticals = { set: ids.map((value) => ({ id: value })) };
      }
      if (data.base?.tagSlugs) {
        // B3: keep the implicit m2m in sync with the tagSlugs JSON cache in the
        // same UPDATE call — adds new, removes dropped, never deletes Tag rows.
        recipeUpdateData.tags = { set: data.base.tagSlugs.map((slug) => ({ slug })) };
      }

      if (Object.keys(recipeUpdateData).length > 0) {
        await tx.recipe.update({ where: { id }, data: recipeUpdateData });
      }
      if (needsRecipeLinks && currentRecipe) {
        const nextSlug = typeof patch.slug === "string" ? patch.slug : currentRecipe.slug;
        const productRefs = data.base?.relatedProductIds ?? (currentRecipe.relatedProductIds as string[] | null) ?? [];
        await syncRecipeProductLinks(tx, currentRecipe.slug, nextSlug, productRefs);
      }
      if (data.variations?.length) {
        await Promise.all(
          data.variations.map((v) => {
            const { id: vid, steps, topping, bakingProfile, ...meta } = v;
            const vPatch: Record<string, unknown> = {
              ...meta,
              // client shape (topping/bakingProfile) → DB columns (…Json)
              ...(topping !== undefined ? { toppingJson: topping ?? null } : {}),
              ...(bakingProfile !== undefined ? { bakingProfileJson: bakingProfile ?? null } : {}),
            };
            if (steps) vPatch.steps = steps;
            return tx.recipeVariation.update({ where: { id: vid }, data: vPatch });
          }),
        );
      }
      if (data.reapproveOnEdit) await reapproveCreatorEdit(tx, id);
      else if (
        data.base?.published === true ||
        data.variations?.some((variation) => variation.published === true)
      ) {
        await assertRecipePublishable(tx, id);
      }
    },
    TX_OPTS,
  );
  return true;
}

/* ------------------------------------------------------------------ */
/* Formula replace (one atomic sweep per variation)                    */
/* ------------------------------------------------------------------ */

export async function replaceFormula(
  variationId: string,
  rows: AdminFormulaRow[],
  measure?: { measureMode?: "bakers" | "standard" | "ratio"; ratioLabel?: string | null },
  reapproveOnEdit = false,
): Promise<void> {
  await db.$transaction(
    async (tx) => {
      const parent = await tx.recipeVariation.findUnique({
        where: { id: variationId },
        select: { recipeId: true, published: true },
      });
      if (!parent) throw new Error("variation_not_found");
      await tx.formulaItem.deleteMany({ where: { variationId } });
      // dedupe by ingredientId (join table is @@unique(variationId, ingredientId))
      const seen = new Set<string>();
      const unique = rows.filter((r) => {
        if (!r.ingredientId || seen.has(r.ingredientId)) return false;
        seen.add(r.ingredientId);
        return true;
      });
      if (unique.length > 0) {
        await tx.formulaItem.createMany({
          data: unique.map((r, i) => ({
            variationId,
            ingredientId: r.ingredientId,
            bakersPct: r.bakersPct,
            isFlour: r.isFlour,
            isWater: r.isWater,
            // UNIFIED QUANTITY MODEL — legacy callers without unit → "g"
            unit: r.unit ?? "g",
            order: i,
          })),
        });
      }
      // MEASURE.SYS — mode + ratio label ride along with the formula save;
      // omitted fields leave the variation untouched (backward compatible).
      if (measure && (measure.measureMode !== undefined || measure.ratioLabel !== undefined)) {
        await tx.recipeVariation.update({
          where: { id: variationId },
          data: {
            ...(measure.measureMode !== undefined ? { measureMode: measure.measureMode } : {}),
            ...(measure.ratioLabel !== undefined ? { ratioLabel: measure.ratioLabel } : {}),
          },
        });
      }
      // T1 — auto hydration tag on bakers-mode saves (family-level m2m)
      await syncHydrationTag(tx, variationId, unique, measure?.measureMode);
      if (reapproveOnEdit) await reapproveCreatorEdit(tx, parent.recipeId);
      else if (parent.published) await assertRecipePublishable(tx, parent.recipeId);
    },
    TX_OPTS,
  );
}

/* ------------------------------------------------------------------ */
/* B3 — slug-based simple editors                                      */
/*                                                                     */
/* The [id] dynamic segment name is forced by the pre-existing R4b     */
/* editor routes (Next.js forbids two different dynamic names at the   */
/* same level); the VALUE these helpers receive is the recipe SLUG     */
/* (cuid ids resolve too).                                             */
/* ------------------------------------------------------------------ */

/** Resolve a recipe by cuid id OR slug in one query. */
export async function getAdminRecipeByRef(ref: string): Promise<AdminRecipeFull | null> {
  const r = await db.recipe.findFirst({
    where: { OR: [{ id: ref }, { slug: ref }] },
    include: ADMIN_RECIPE_INCLUDE,
  });
  return r ? mapAdminRecipeFull(r) : null;
}

/** Variation for the B3 variation editor — single narrow query for just the target variation. */
export async function getAdminVariationForEdit(
  recipeRef: string,
  variationSlug: string,
): Promise<{ recipe: { id: string; slug: string; verticalId: string }; variation: AdminVariation } | null> {
  const recipe = await db.recipe.findFirst({
    where: { OR: [{ id: recipeRef }, { slug: recipeRef }] },
    select: {
      id: true,
      slug: true,
      verticalId: true,
      variations: {
        where: { OR: [{ slug: variationSlug }, { id: variationSlug }] },
        include: ADMIN_VARIATION_INCLUDE,
      },
    },
  });
  if (!recipe) return null;
  const variationRow =
    recipe.variations.find((v) => v.slug === variationSlug) ??
    recipe.variations.find((v) => v.id === variationSlug);
  if (!variationRow) return null;
  return {
    recipe: { id: recipe.id, slug: recipe.slug, verticalId: recipe.verticalId },
    variation: mapAdminVariation(variationRow),
  };
}

export type VariationFullUpdate = {
  servings?: number | null;
  authorId?: string | null;
  nameFa: string;
  nameEn: string;
  difficulty?: "easy" | "medium" | "advanced" | "professional" | null;
  source: string;
  videoUrl?: string | null;
  targetPieces: number;
  targetWeightPerPieceG: number;
  fermentType: string;
  fermentHours: number;
  fermentTempC: number;
  published: boolean;
  isPro: boolean;
  accessLevel?: "public" | "club" | "pro";
  prefermentType: string | null;
  prefermentFlourPct: number | null;
  prefermentHydrationPct: number | null;
  prefermentYeastPct: number | null;
  starterHydrationPct: number | null;
  proNotesFa: string | null;
  proNotesEn: string | null;
  steps: AdminStepBlock[];
  formula: {
    ingredientId: string;
    bakersPct: number;
    isFlour: boolean;
    isWater: boolean;
    /** optional for legacy callers — persisted as "g" when missing */
    unit?: string;
  }[];
  /** UNIFIED QUANTITY MODEL — optional; omitted = unchanged (legacy safe) */
  measureMode?: "bakers" | "standard" | "ratio";
  ratioLabel?: string | null;
  relatedArticleIds?: string[];
  relatedProductIds?: string[];
  relatedToolIds?: string[];
  reapproveOnEdit?: boolean;
};

/**
 * B3 variation save — ONE atomic transaction for meta + steps + formula
 * (meta/steps via the R4b VariationMetaUpdate mapping; formula via the
 * replaceFormula delete+createMany sweep, deduped by ingredientId,
 * order = array index). Only fields in VariationFullUpdate are written —
 * the variation slug is the URL identifier and is NOT accepted.
 */
export async function updateAdminVariationFull(
  variationId: string,
  data: VariationFullUpdate,
): Promise<boolean> {
  await db.$transaction(
    async (tx) => {
      const parent = await tx.recipeVariation.findUnique({
        where: { id: variationId },
        select: { recipeId: true },
      });
      if (!parent) throw new Error("variation_not_found");
      const { steps, formula, reapproveOnEdit, ...meta } = data;
      await tx.recipeVariation.update({
        where: { id: variationId },
        data: {
          ...meta,
          ...(meta.relatedToolIds !== undefined
            ? { relatedToolIds: sanitizeRelatedToolIds(meta.relatedToolIds) }
            : {}),
          steps,
        },
      });
      await tx.formulaItem.deleteMany({ where: { variationId } });
      const seen = new Set<string>();
      const unique = formula.filter((r) => {
        if (!r.ingredientId || seen.has(r.ingredientId)) return false;
        seen.add(r.ingredientId);
        return true;
      });
      if (unique.length > 0) {
        await tx.formulaItem.createMany({
          data: unique.map((r, i) => ({
            variationId,
            ingredientId: r.ingredientId,
            bakersPct: r.bakersPct,
            isFlour: r.isFlour,
            isWater: r.isWater,
            unit: r.unit ?? "g",
            order: i,
          })),
        });
      }
      // T1 — auto hydration tag on bakers-mode saves (family-level m2m)
      // (measureMode and ratioLabel are already written in the meta update above.)
      await syncHydrationTag(tx, variationId, unique, data.measureMode);
      if (reapproveOnEdit) await reapproveCreatorEdit(tx, parent.recipeId);
      else if (meta.published) await assertRecipePublishable(tx, parent.recipeId);
    },
    TX_OPTS,
  );
  return true;
}

/* ------------------------------------------------------------------ */
/* Variations CRUD + clone                                             */
/* ------------------------------------------------------------------ */

export async function createVariation(
  recipeId: string,
  input: { nameFa: string; nameEn: string; slug?: string; measureMode?: "bakers" | "standard" | "ratio" },
): Promise<{ id: string; slug: string }> {
  const recipe = await db.recipe.findUnique({
    where: { id: recipeId },
    // UNIFIED QUANTITY MODEL — vertical decides the default measure mode
    select: { slug: true, verticalId: true, authorId: true },
  });
  if (!recipe) throw new Error("not_found");

  const base = slugifyEn(input.slug || input.nameEn) || "variation";
  let slug = base;
  let n = 2;
  // @@unique(recipeId, slug) — unique-ify within this recipe
  while (
    await db.recipeVariation.findFirst({
      where: { recipeId, slug },
      select: { id: true },
    })
  ) {
    slug = `${base}-${n}`;
    n += 1;
  }

  const v = await db.recipeVariation.create({
    data: {
      recipeId,
      authorId: recipe.authorId,
      slug,
      nameFa: input.nameFa.trim() || input.nameEn.trim(),
      nameEn: input.nameEn.trim() || input.nameFa.trim(),
      source: "",
      targetPieces: 1,
      targetWeightPerPieceG: 0,
      fermentType: "room",
      fermentHours: 0,
      fermentTempC: 22,
      steps: [],
      published: false,
      statusFa: "draft",
      statusEn: "draft",
      // UNIFIED QUANTITY MODEL — client override, else vertical-based default
      measureMode: input.measureMode ?? defaultMeasureMode(recipe.verticalId),
    },
    select: { id: true, slug: true },
  });
  return v;
}

export async function cloneVariation(vid: string): Promise<{ id: string; slug: string }> {
  const result = await db.$transaction(
    async (tx) => {
      const v = await tx.recipeVariation.findUnique({
        where: { id: vid },
        include: { items: { orderBy: { order: "asc" } } },
      });
      if (!v) throw new Error("not_found");

      const base = `${v.slug}-copy`;
      let slug = base;
      let n = 2;
      while (
        await tx.recipeVariation.findFirst({
          where: { recipeId: v.recipeId, slug },
          select: { id: true },
        })
      ) {
        slug = `${base}-${n}`;
        n += 1;
      }

      const copy = await tx.recipeVariation.create({
        data: {
          recipeId: v.recipeId,
          authorId: v.authorId,
          slug,
          nameFa: `${v.nameFa} (کپی)`,
          nameEn: `${v.nameEn} (copy)`,
          source: v.source,
          difficulty: v.difficulty,
          servings: v.servings,
          targetPieces: v.targetPieces,
          targetWeightPerPieceG: v.targetWeightPerPieceG,
          fermentType: v.fermentType,
          fermentHours: v.fermentHours,
          fermentTempC: v.fermentTempC,
          steps: v.steps as unknown as AdminStepBlock[],
          published: false, // clones always start as drafts
          statusFa: "draft",
          statusEn: "draft",
          isPro: v.isPro,
          proNotesFa: v.proNotesFa,
          proNotesEn: v.proNotesEn,
          relatedArticleIds: (v.relatedArticleIds as string[] | null) ?? [],
          relatedProductIds: (v.relatedProductIds as string[] | null) ?? [],
          relatedToolIds: (v.relatedToolIds as string[] | null) ?? [],
          prefermentType: v.prefermentType,
          prefermentFlourPct: v.prefermentFlourPct,
          prefermentHydrationPct: v.prefermentHydrationPct,
          prefermentYeastPct: v.prefermentYeastPct,
          starterHydrationPct: v.starterHydrationPct,
          // UNIFIED QUANTITY MODEL — clones inherit the source's measure mode
          measureMode: v.measureMode,
          ratioLabel: v.ratioLabel,
          toppingJson: v.toppingJson ?? undefined,
          bakingProfileJson: v.bakingProfileJson ?? undefined,
        },
        select: { id: true, slug: true },
      });

      if (v.items.length > 0) {
        await tx.formulaItem.createMany({
          data: v.items.map((it, i) => ({
            variationId: copy.id,
            ingredientId: it.ingredientId,
            bakersPct: it.bakersPct,
            isFlour: it.isFlour,
            isWater: it.isWater,
            unit: it.unit,
            order: i,
          })),
        });
      }
      return copy;
    },
    TX_OPTS,
  );
  return result;
}

export async function deleteVariation(vid: string, reapproveOnEdit = false): Promise<boolean> {
  try {
    await db.$transaction(async (tx) => {
      const variation = await tx.recipeVariation.findUnique({ where: { id: vid }, select: { recipeId: true } });
      if (!variation) throw new Error("variation_not_found");
      await tx.recipeVariation.delete({ where: { id: vid } });
      if (reapproveOnEdit) await reapproveCreatorEdit(tx, variation.recipeId);
    }, TX_OPTS);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Publish / unpublish                                                 */
/* ------------------------------------------------------------------ */

export type PublishOutcome = {
  published: boolean;
  statusFa: string;
  statusEn: string;
  touched: string[];
};

export async function setRecipePublish(
  id: string,
  locale: "fa" | "en" | "all",
  action: "publish" | "unpublish",
  actorId?: string,
): Promise<PublishOutcome | null> {
  const outcome = await db.$transaction(async (tx) => {
    const recipe = await tx.recipe.findUnique({
      where: { id },
      select: { tagSlugs: true, statusFa: true, statusEn: true, published: true },
    });
    if (!recipe) return null;
    if (action === "publish") await assertRecipePublishable(tx, id);

    const statusFa = locale === "fa" || locale === "all"
      ? (action === "publish" ? "published" : "draft")
      : recipe.statusFa;
    const statusEn = locale === "en" || locale === "all"
      ? (action === "publish" ? "published" : "draft")
      : recipe.statusEn;
    const published = isRecipePublished(statusFa, statusEn);
    await tx.recipe.update({ where: { id }, data: { statusFa, statusEn, published } });
    if (actorId) await tx.adminAuditEvent.create({ data: {
      actorId,
      action: "content_publication_changed",
      entityType: "recipe",
      entityId: id,
      beforeJson: { published: recipe.published, statusFa: recipe.statusFa, statusEn: recipe.statusEn },
      afterJson: { published, statusFa, statusEn },
    } });
    return {
      published,
      statusFa,
      statusEn,
      tagSlugs: (recipe.tagSlugs as string[] | null) ?? [],
    };
  }, TX_OPTS);
  if (!outcome) return null;

  const { published, statusFa, statusEn, tagSlugs } = outcome;
  const touched = revalidateContent({ tags: tagSlugs });
  return { published, statusFa, statusEn, touched };
}

/* ------------------------------------------------------------------ */
/* Delete recipe                                                       */
/* ------------------------------------------------------------------ */

export async function deleteAdminRecipe(id: string, actorId?: string): Promise<boolean> {
  const recipe = await db.recipe.findUnique({
    where: { id },
    select: { slug: true, tagSlugs: true, statusFa: true, statusEn: true, published: true },
  });
  if (!recipe) return false;
  await db.$transaction(async (tx) => {
    if (actorId) await tx.adminAuditEvent.create({ data: {
      actorId,
      action: "content_deleted",
      entityType: "recipe",
      entityId: id,
      beforeJson: { slug: recipe.slug, published: recipe.published, statusFa: recipe.statusFa, statusEn: recipe.statusEn },
      afterJson: { deleted: true },
    } });
    await tx.recipe.delete({ where: { id } }); // variations+items cascade
    const [articleBacklinks, productBacklinks] = await Promise.all([
      tx.article.findMany({
        where: { OR: [
          { relatedRecipeIds: { array_contains: recipe.slug } },
          { relatedRecipeIds: { array_contains: id } },
        ] },
        select: { id: true, relatedRecipeIds: true },
      }),
      tx.product.findMany({
        where: { OR: [
          { relatedRecipeIds: { array_contains: recipe.slug } },
          { relatedRecipeIds: { array_contains: id } },
        ] },
        select: { id: true, relatedRecipeIds: true },
      }),
    ]);
    const updates: Promise<unknown>[] = [];
    for (const article of articleBacklinks) {
      const refs = (article.relatedRecipeIds as string[] | null) ?? [];
      const next = refs.filter((ref) => ref !== recipe.slug && ref !== id);
      if (next.length !== refs.length) {
        updates.push(tx.article.update({ where: { id: article.id }, data: { relatedRecipeIds: next } }));
      }
    }
    for (const product of productBacklinks) {
      const refs = (product.relatedRecipeIds as string[] | null) ?? [];
      const next = refs.filter((ref) => ref !== recipe.slug && ref !== id);
      if (next.length !== refs.length) {
        updates.push(tx.product.update({ where: { id: product.id }, data: { relatedRecipeIds: next } }));
      }
    }
    if (updates.length) await Promise.all(updates);
  }, TX_OPTS);
  revalidateContent({ tags: (recipe.tagSlugs as string[] | null) ?? [] });
  return true;
}

/* ------------------------------------------------------------------ */
/* Registries (editor pickers) — API-call scope, not per-render        */
/* ------------------------------------------------------------------ */

export type RegistryBundle = {
  verticals: { id: string; nameFa: string; nameEn: string }[];
  tags: { id: string; slug: string; nameFa: string; nameEn: string; group: string | null }[];
  ingredients: {
    id: string;
    nameFa: string;
    nameEn: string;
    type: string;
    waterFactor: number;
    // PHASE 2 — nutrition calculator inputs (all nullable in the registry)
    caloriesPer100g: number | null;
    proteinPer100g: number | null;
    carbsPer100g: number | null;
    fatPer100g: number | null;
    fiberPer100g: number | null;
    // R2a — worlds the ingredient belongs to (vertical-aware picker)
    verticalIds: string[];
    // R2b — vocabulary-pruned per-vertical DEFAULT builder group (ONT1 data)
    defaultGroups: Record<string, string>;
    // R2b-3 — registry density for kitchen volume→grams
    densityGperMl: number | null;
    cupWeightG: number | null;
    pieceWeightG: number | null;
    // R2b-4 — EU-14 allergen (and other) tag slugs carried by the ingredient
    tagSlugs: string[];
    /** subset of tagSlugs whose Tag.group is "allergen" (server-classified) */
    allergenTagSlugs: string[];
  }[];
  recipesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
  articlesLight: { id: string; slug: string; titleFa: string; titleEn: string }[];
  productsLight: { id: string; slug: string; nameFa: string; nameEn: string }[];
};

export async function getRegistries(options: { authorId?: string } = {}): Promise<RegistryBundle> {
  // A recipe author gets public related content plus their own drafts. Shared
  // taxonomy still needs to be available to assemble a recipe.
  const scope = registryPickerScope(options.authorId);
  const [verticals, tags, ingredients, recipesLight, articlesLight, productsLight] =
    await Promise.all([
      db.vertical.findMany({
        orderBy: { createdAt: "asc" },
        select: { id: true, nameFa: true, nameEn: true },
      }),
      db.tag.findMany({
        orderBy: { createdAt: "asc" },
        // ONT1 — group rides the admin bundle (allergen multiselect source)
        select: { id: true, slug: true, nameFa: true, nameEn: true, group: true },
      }),
      // R2a — verticals ride the bundle (picker relevance); flattened to ids
      db.ingredient
        .findMany({
          orderBy: [{ type: "asc" }, { createdAt: "asc" }],
          select: {
            id: true,
            nameFa: true,
            nameEn: true,
            type: true,
            waterFactor: true,
            // PHASE 2 — nutrition calculator inputs
            caloriesPer100g: true,
            proteinPer100g: true,
            carbsPer100g: true,
            fatPer100g: true,
            fiberPer100g: true,
            // R2b-3 — kitchen Σ-WEIGHT volume conversion consumes this
            densityGperMl: true,
            cupWeightG: true,
            pieceWeightG: true,
            // R2b-4 — allergen alerts resolve from the ingredient's tags
            // (group rides so the EU-14 class is decided server-side)
            tags: { select: { slug: true, group: true } },
            verticals: { select: { id: true } },
            defaultGroupJson: true,
          },
        })
        .then((rows) =>
          rows.map(({ verticals, defaultGroupJson, tags, ...rest }) => ({
            ...rest,
            verticalIds: verticals.map((v) => v.id).sort(),
            tagSlugs: tags.map((t) => t.slug).sort(),
            allergenTagSlugs: tags
              .filter((t) => t.group === "allergen")
              .map((t) => t.slug)
              .sort(),
            defaultGroups: pruneDefaultGroups(defaultGroupJson ?? {}, INGREDIENT_GROUP_VOCAB),
          })),
        ),
      db.recipe.findMany({
        ...(scope.recipes ? { where: scope.recipes } : {}),
        orderBy: { createdAt: "asc" },
        select: { id: true, slug: true, titleFa: true, titleEn: true },
      }),
      db.article.findMany({
        ...(scope.articles ? { where: scope.articles } : {}),
        orderBy: { createdAt: "asc" },
        select: { id: true, slug: true, titleFa: true, titleEn: true },
      }),
      db.product.findMany({
        ...(scope.products ? { where: scope.products } : {}),
        orderBy: { createdAt: "asc" },
        select: { id: true, slug: true, nameFa: true, nameEn: true },
      }),
    ]);
  return { verticals, tags, ingredients, recipesLight, articlesLight, productsLight };
}

/* ------------------------------------------------------------------ */
/* Inline registry creates (create-on-type)                            */
/* ------------------------------------------------------------------ */

function slugifyTag(name: string): string {
  const ascii = slugifyEn(name);
  return ascii || `tag-${Date.now().toString(36)}`;
}

export async function createTag(input: {
  nameFa: string;
  nameEn?: string;
  slug?: string;
}): Promise<{ id: string; slug: string; nameFa: string; nameEn: string }> {
  const base = slugifyEn(input.slug || input.nameEn || input.nameFa);
  let slug = slugifyTag(base);
  let n = 2;
  while (await db.tag.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${slugifyTag(base)}-${n}`;
    n += 1;
  }
  const t = await db.tag.create({
    data: {
      slug,
      nameFa: input.nameFa.trim(),
      nameEn: (input.nameEn?.trim() || input.nameFa.trim()),
    },
    select: { id: true, slug: true, nameFa: true, nameEn: true },
  });
  revalidateContent({ tags: [t.slug] }); // new tag pages/sitemaps
  return t;
}

export async function createIngredient(input: {
  nameFa: string;
  nameEn?: string;
  type: string;
  waterFactor?: number;
}): Promise<{ id: string; nameFa: string; nameEn: string; type: string; waterFactor: number }> {
  const id = slugifyEn(input.nameEn || input.nameFa) || `ing-${Date.now().toString(36)}`;
  const exists = await db.ingredient.findUnique({ where: { id }, select: { id: true } });
  const g = await db.ingredient.create({
    data: {
      id: exists ? `${id}-${Date.now().toString(36)}` : id,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn?.trim() || input.nameFa.trim(),
      type: input.type,
      waterFactor: input.waterFactor ?? 1.0,
    },
    select: { id: true, nameFa: true, nameEn: true, type: true, waterFactor: true },
  });
  return g;
}
