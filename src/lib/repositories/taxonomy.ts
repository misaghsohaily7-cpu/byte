import { cache } from "react";
import { db } from "@/lib/db";
import { revalidateContent } from "@/lib/revalidate-content";
import { slugifyEn } from "@/lib/repositories/recipes";
import { pruneDefaultGroups, projectIngredientOntology } from "@/lib/schemas/ingredient";
import type { NutritionPer100In } from "@/lib/schemas/ingredient";
import { INGREDIENT_GROUP_VOCAB } from "@/lib/admin/vertical-builders";
import { canonicalVerticalColor } from "@/lib/vertical-colors";
import tagGroupSeed from "@/data/tag-groups.json";

/** ONT3b provenance vocabulary — "manual" = a curator/editor filled the
 *  panel (this manager, the promotion queue), USDA source labels = the staged
 *  FDC fill (prisma/apply-usda-nutrition.mjs). Kept literal here so the
 *  server bundle never imports that one-shot script. */
export const NUTRITION_SOURCE_MANUAL = "manual";

/**
 * Admin repository — TAXONOMY (R4b-2): full Tags + Ingredients managers.
 *
 * IS_FLOUR / IS_WATER DERIVATION (owner-confirmed, R4b-2): there are NO
 * per-ingredient flag columns — `is_flour` ≡ (type === "flour") and
 * `is_water` ≡ (type === "water"). The Bread Builder AND this manager both
 * read the same registry `type`, so they can never drift. Registry `type`
 * is the single source of truth.
 *
 * Dough-water factors are stored in the registry and are only used by the
 * bakery/pastry formula when a row is assigned to its LIQUIDS group. They
 * are unrelated to nutrition and all other recipe calculations.
 */

export type TagWithUsage = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  group: string | null;
  usage: { recipes: number; articles: number; products: number; total: number };
  createdAt: string;
};

export type IngredientWithUsage = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  unit: string | null;
  /* ONT1 — master-ingredient ontology (ADMIN flight only; never public) */
  foodonId: string | null;
  gtin: string | null;
  densityGperMl: number | null;
  cupWeightG: number | null;
  pieceWeightG: number | null;
  defaultGroupJson: Record<string, string> | null;
  verticalIds: string[];
  allergenTagSlugs: string[];
  /* R2a — ALL facet tag slugs/groups present on this ingredient (admin page
     secondary filter; derived from real tags, never invented). */
  tagSlugs: string[];
  tagGroups: string[];
  usageCount: number; // formula rows referencing it
  /* ONT3b — the per-100g panel + provenance. NULL means unknown (G1: NULL ≠ 0 —
     an explicit source 0 is a real "verified zero" and stays 0). */
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  nutritionSource: string | null;
  nutritionUpdatedAt: string | null;
  createdAt: string;
};

/** ONT1 ontology write slice shared by create + update (route-validated). */
export type IngredientOntologyWrite = {
  foodonId?: string | null;
  gtin?: string | null;
  densityGperMl?: number | null;
  cupWeightG?: number | null;
  pieceWeightG?: number | null;
  defaultGroupJson?: Record<string, string> | null;
  verticalIds?: string[];
  allergenTagSlugs?: string[];
  dietaryTagSlugs?: string[];
};

const nz = (v: string | null | undefined): string | null => {
  const t = v?.trim();
  return t ? t : null;
};

/**
 * ONT1 G10 — existence checks for every ingredient reference field:
 * verticalIds must be registry verticals, allergen slugs must be REAL tags
 * of the `allergen` group, default-group values must sit in that vertical's
 * builder vocabulary. Unknown entries are pruned, never invented.
 */
async function resolveOntology(input: IngredientOntologyWrite) {
  const out: {
    foodonId?: string | null;
    gtin?: string | null;
    densityGperMl?: number | null;
    cupWeightG?: number | null;
    pieceWeightG?: number | null;
    defaultGroupJson?: Record<string, string> | null;
    verticalConnect?: { id: string }[];
    allergenConnect?: { id: string }[];
    dietaryConnect?: { id: string }[];
  } = {};
  if (input.foodonId !== undefined) out.foodonId = nz(input.foodonId);
  if (input.gtin !== undefined) out.gtin = nz(input.gtin);
  if (input.densityGperMl !== undefined) out.densityGperMl = input.densityGperMl;
  if (input.cupWeightG !== undefined) out.cupWeightG = input.cupWeightG;
  if (input.pieceWeightG !== undefined) out.pieceWeightG = input.pieceWeightG;
  if (input.defaultGroupJson !== undefined) {
    out.defaultGroupJson = input.defaultGroupJson
      ? pruneDefaultGroups(input.defaultGroupJson, INGREDIENT_GROUP_VOCAB)
      : null;
  }
  const wantVerticals = input.verticalIds !== undefined
    ? [...new Set(input.verticalIds.map((s) => s.trim()).filter(Boolean))]
    : null;
  const wantAllergens = input.allergenTagSlugs !== undefined
    ? [...new Set(input.allergenTagSlugs.map((s) => s.trim()).filter(Boolean))]
    : null;
  const wantDietary = input.dietaryTagSlugs !== undefined
    ? [...new Set(input.dietaryTagSlugs.map((s) => s.trim()).filter(Boolean))]
    : null;

  const [verticalRows, allergenRows, dietaryRows] = await Promise.all([
    wantVerticals && wantVerticals.length
      ? db.vertical.findMany({ where: { id: { in: wantVerticals } }, select: { id: true } })
      : Promise.resolve([] as { id: string }[]),
    wantAllergens && wantAllergens.length
      ? db.tag.findMany({ where: { slug: { in: wantAllergens }, group: "allergen" }, select: { id: true } })
      : Promise.resolve([] as { id: string }[]),
    wantDietary && wantDietary.length
      ? db.tag.findMany({ where: { slug: { in: wantDietary }, group: "dietary" }, select: { id: true } })
      : Promise.resolve([] as { id: string }[]),
  ]);

  if (wantVerticals !== null) out.verticalConnect = verticalRows.map((r) => ({ id: r.id }));
  if (wantAllergens !== null) out.allergenConnect = allergenRows.map((r) => ({ id: r.id }));
  if (wantDietary !== null) out.dietaryConnect = dietaryRows.map((r) => ({ id: r.id }));
  return out;
}

/**
 * REG1c — the two write paths need DIFFERENT relation shapes: Prisma accepts
 * `set` on UPDATE but requires `connect` on CREATE. createIngredientFull
 * used to spread the update shape into a create, so any payload carrying
 * worlds (or allergen slugs) threw a 500. `mode` picks the shape at the one
 * place the patch is built. Exported so the contract is pinned in tests.
 */
export function ontologyPatch(
  o: Awaited<ReturnType<typeof resolveOntology>>,
  mode: "create" | "update" = "update",
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  if (o.foodonId !== undefined) patch.foodonId = o.foodonId;
  if (o.gtin !== undefined) patch.gtin = o.gtin;
  if (o.densityGperMl !== undefined) patch.densityGperMl = o.densityGperMl;
  if (o.cupWeightG !== undefined) patch.cupWeightG = o.cupWeightG;
  if (o.pieceWeightG !== undefined) patch.pieceWeightG = o.pieceWeightG;
  if (o.defaultGroupJson !== undefined) patch.defaultGroupJson = o.defaultGroupJson;
  const rel =
    mode === "create"
      ? (ids: { id: string }[]) => ({ connect: ids })
      : (ids: { id: string }[]) => ({ set: ids });
  if (o.verticalConnect) patch.verticals = rel(o.verticalConnect);
  // allergens + dietary are FACETS of the one tag m2m — merge them so saving
  // one facet never silently drops the other
  if (o.allergenConnect || o.dietaryConnect) {
    patch.tags = rel([...(o.allergenConnect ?? []), ...(o.dietaryConnect ?? [])]);
  }
  return patch;
}

const ONT_ING_SELECT = {
  id: true,
  nameFa: true,
  nameEn: true,
  type: true,
  waterFactor: true,
  unit: true,
  foodonId: true,
  gtin: true,
  densityGperMl: true,
  cupWeightG: true,
  pieceWeightG: true,
  defaultGroupJson: true,
  // ONT3b — the nutrition panel + its provenance (NULL until filled; G1)
  caloriesPer100g: true,
  proteinPer100g: true,
  carbsPer100g: true,
  fatPer100g: true,
  fiberPer100g: true,
  nutritionSource: true,
  nutritionUpdatedAt: true,
  createdAt: true,
  verticals: { select: { id: true } },
  tags: { select: { slug: true, group: true } },
  _count: { select: { items: true } },
} as const;

type OntIngredientRow = {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  unit: string | null;
  foodonId: string | null;
  gtin: string | null;
  densityGperMl: number | null;
  cupWeightG: number | null;
  pieceWeightG: number | null;
  defaultGroupJson: unknown;
  caloriesPer100g: number | null;
  proteinPer100g: number | null;
  carbsPer100g: number | null;
  fatPer100g: number | null;
  fiberPer100g: number | null;
  nutritionSource: string | null;
  nutritionUpdatedAt: Date | null;
  createdAt: Date;
  verticals: { id: string }[];
  tags: { slug: string; group: string | null }[];
  _count: { items: number };
};

function mapIngredientRow(g: OntIngredientRow): IngredientWithUsage {
  const projected = projectIngredientOntology(g);
  return {
    id: g.id,
    nameFa: g.nameFa,
    nameEn: g.nameEn,
    type: g.type,
    waterFactor: g.waterFactor,
    unit: g.unit,
    foodonId: g.foodonId,
    gtin: g.gtin,
    densityGperMl: g.densityGperMl,
    cupWeightG: g.cupWeightG,
    pieceWeightG: g.pieceWeightG,
    defaultGroupJson:
      g.defaultGroupJson && typeof g.defaultGroupJson === "object"
        ? pruneDefaultGroups(g.defaultGroupJson, INGREDIENT_GROUP_VOCAB)
        : null,
    verticalIds: projected.verticalIds,
    allergenTagSlugs: projected.allergenTagSlugs,
    tagSlugs: g.tags.map((t) => t.slug).sort(),
    tagGroups: [...new Set(g.tags.map((t) => t.group).filter((x): x is string => !!x))].sort(),
    usageCount: g._count.items,
    // ONT3b — the panel travels with its provenance; nulls stay null (G1)
    caloriesPer100g: g.caloriesPer100g,
    proteinPer100g: g.proteinPer100g,
    carbsPer100g: g.carbsPer100g,
    fatPer100g: g.fatPer100g,
    fiberPer100g: g.fiberPer100g,
    nutritionSource: g.nutritionSource,
    nutritionUpdatedAt: g.nutritionUpdatedAt?.toISOString() ?? null,
    createdAt: g.createdAt.toISOString(),
  };
}

/** I1 — G10 existence check for a Vertical registry id (user.specialty). */
export async function verticalExists(id: string): Promise<boolean> {
  const row = await db.vertical.findUnique({ where: { id }, select: { id: true } });
  return !!row;
}

/** I1 — the specialty picker's options (registry verticals, name-ordered). */
export type VerticalOption = { id: string; nameFa: string; nameEn: string };

export const listVerticals = cache(async (): Promise<VerticalOption[]> => {
  return db.vertical.findMany({
    orderBy: { nameEn: "asc" },
    select: { id: true, nameFa: true, nameEn: true },
  });
});

export async function listIngredientsWithUsage(): Promise<IngredientWithUsage[]> {
  const rows = await db.ingredient.findMany({
    orderBy: [{ type: "asc" }, { createdAt: "asc" }],
    select: ONT_ING_SELECT,
  });
  return rows.map(mapIngredientRow);
}

/** ONT1 — one ingredient in the FULL admin shape (registry routes reuse). */
export async function getIngredientWithUsage(id: string): Promise<IngredientWithUsage | null> {
  const row = await db.ingredient.findUnique({ where: { id }, select: ONT_ING_SELECT });
  return row ? mapIngredientRow(row) : null;
}

/**
 * Rail E7 — impact drill-down: WHICH recipes a formula ingredient feeds.
 * `usageCount` (formula rows) tells an editor "how many", never "which"; this
 * shape answers the latter so a change to nutrition/units/removal is assessed
 * BEFORE it lands. One recipe appears once, carrying how many of its variations
 * reference the ingredient (distinct variationIds) and whether it is live.
 */
export type IngredientUsageItem = {
  recipeId: string;
  recipeSlug: string;
  recipeTitleFa: string;
  recipeTitleEn: string;
  /** vertical registry id — the badge's label (e.g. "bakery") */
  vertical: string;
  /** vertical color token — drives the badge tint (vertical-colors.ts) */
  verticalColor: string;
  /** distinct variations of THIS recipe that reference the ingredient */
  variationCount: number;
  /** false = draft/unpublished: the impacted content is not live yet */
  isPublished: boolean;
};

/** The select shape getIngredientUsage reads (pure so the grouping is testable). */
export type IngredientUsageRow = {
  variationId: string;
  variation: {
    recipe: {
      id: string;
      slug: string;
      titleFa: string;
      titleEn: string;
      published: boolean;
      updatedAt: Date;
      vertical: { id: string; color: string };
    };
  };
};

/**
 * PURE — group formula rows into one entry per recipe. Distinct variations are
 * counted via a Set (a duplicated formula row must not inflate the count), and
 * recipes are ordered by updatedAt DESC (most recently touched first: the ones
 * an editor most likely just changed). Single pass, O(rows).
 */
export function aggregateIngredientUsage(rows: IngredientUsageRow[]): IngredientUsageItem[] {
  const byRecipe = new Map<
    string,
    { item: IngredientUsageItem; variationIds: Set<string>; updatedAt: number }
  >();
  for (const row of rows) {
    const rec = row.variation.recipe;
    let entry = byRecipe.get(rec.id);
    if (!entry) {
      entry = {
        item: {
          recipeId: rec.id,
          recipeSlug: rec.slug,
          recipeTitleFa: rec.titleFa,
          recipeTitleEn: rec.titleEn,
          vertical: rec.vertical.id,
          verticalColor: canonicalVerticalColor(rec.vertical.id, rec.vertical.color),
          variationCount: 0,
          isPublished: rec.published,
        },
        variationIds: new Set<string>(),
        updatedAt: rec.updatedAt.getTime(),
      };
      byRecipe.set(rec.id, entry);
    }
    entry.variationIds.add(row.variationId);
  }
  return [...byRecipe.values()]
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(({ item, variationIds }) => ({ ...item, variationCount: variationIds.size }));
}

/**
 * Rail E7 — every recipe that references this ingredient, in ONE query (no
 * N+1): FormulaItem → variation → recipe → vertical, then grouped in memory by
 * aggregateIngredientUsage.
 */
export async function getIngredientUsage(ingredientId: string): Promise<IngredientUsageItem[]> {
  const rows = await db.formulaItem.findMany({
    where: { ingredientId },
    select: {
      variationId: true,
      variation: {
        select: {
          recipe: {
            select: {
              id: true,
              slug: true,
              titleFa: true,
              titleEn: true,
              published: true,
              updatedAt: true,
              vertical: { select: { id: true, color: true } },
            },
          },
        },
      },
    },
  });
  return aggregateIngredientUsage(rows);
}

export async function updateIngredient(
  id: string,
  data: {
    nameFa?: string;
    nameEn?: string;
    type?: string;
    waterFactor?: number;
    unit?: string | null;
  } & IngredientOntologyWrite & { nutritionPer100?: NutritionPer100In },
): Promise<{ ok: true } | { ok: false; reason: "not_found" }> {
  const patch: Record<string, unknown> = {};
  if (data.nameFa?.trim()) patch.nameFa = data.nameFa.trim();
  if (data.nameEn?.trim()) patch.nameEn = data.nameEn.trim();
  if (data.type?.trim()) patch.type = data.type.trim();
  if (typeof data.waterFactor === "number") patch.waterFactor = data.waterFactor;
  if (data.unit !== undefined) patch.unit = data.unit?.trim() || null;
  Object.assign(patch, ontologyPatch(await resolveOntology(data)));
  // UI2 — the nutrition panel + provenance. Present in the payload → the
  // editor owns it: "manual" beats pretending it came from the USDA stage.
  // A cleared side writes NULL (G1: unknown ≠ 0).
  if (data.nutritionPer100) {
    const n = data.nutritionPer100;
    patch.caloriesPer100g = n.kcal ?? null;
    patch.proteinPer100g = n.protein ?? null;
    patch.carbsPer100g = n.carbs ?? null;
    patch.fatPer100g = n.fat ?? null;
    patch.fiberPer100g = n.fiber ?? null;
    patch.nutritionSource = NUTRITION_SOURCE_MANUAL;
    patch.nutritionUpdatedAt = new Date();
  }
  if (Object.keys(patch).length === 0) return { ok: true };
  try {
    await db.ingredient.update({ where: { id }, data: patch });
    // hydration math embeds factors → recipe pages revalidate
    revalidateContent();
    return { ok: true };
  } catch {
    return { ok: false, reason: "not_found" };
  }
}

/** Create with unit — registry editor + create-on-type share this. */
export async function createIngredientFull(
  input: {
    id?: string;
    nameFa: string;
    nameEn?: string;
    type: string;
    waterFactor?: number;
    unit?: string | null;
  } & IngredientOntologyWrite,
): Promise<IngredientWithUsage> {
  const idBase = input.id?.trim() ||
    slugifyEn(input.nameEn || input.nameFa) || `ing-${Date.now().toString(36)}`;
  let id = idBase;
  let n = 2;
  while (await db.ingredient.findUnique({ where: { id }, select: { id: true } })) {
    if (input.id) throw new Error(`ingredient id already exists: ${input.id}`);
    id = `${idBase}-${n}`;
    n += 1;
  }
  const onto = ontologyPatch(await resolveOntology(input), "create");
  const g = await db.ingredient.create({
    data: {
      id,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn?.trim() || input.nameFa.trim(),
      type: input.type,
      waterFactor: input.waterFactor ?? 1.0,
      unit: input.unit?.trim() || null,
      ...onto,
    },
    select: ONT_ING_SELECT,
  });
  return mapIngredientRow(g);
}

const TX_OPTS = { maxWait: 30_000, timeout: 120_000 } as const;

/* ------------------------------------------------------------------ */
/* TAGS                                                                */
/* ------------------------------------------------------------------ */

function countTagSlugs(rows: Array<{ tagSlugs: unknown }>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!Array.isArray(row.tagSlugs)) continue;
    const unique = new Set<string>();
    for (const slug of row.tagSlugs) {
      if (typeof slug === "string" && slug) unique.add(slug);
    }
    for (const slug of unique) {
      counts.set(slug, (counts.get(slug) ?? 0) + 1);
    }
  }
  return counts;
}

export async function listTagsWithUsage(): Promise<TagWithUsage[]> {
  // Usage comes from the tagSlugs JSON caches — the SAME source the public
  // mapper and tag pages read. Four parallel queries replace the old 3×N
  // per-tag count fan-out while preserving exact distinct-row semantics.
  const [rows, recipeRows, articleRows, productRows] = await Promise.all([
    db.tag.findMany({
      orderBy: { createdAt: "asc" },
      select: { id: true, slug: true, nameFa: true, nameEn: true, group: true, createdAt: true },
    }),
    db.recipe.findMany({ select: { tagSlugs: true } }),
    db.article.findMany({ select: { tagSlugs: true } }),
    db.product.findMany({ select: { tagSlugs: true } }),
  ]);

  const recipeCounts = countTagSlugs(recipeRows);
  const articleCounts = countTagSlugs(articleRows);
  const productCounts = countTagSlugs(productRows);

  return rows.map((t) => {
    const recipes = recipeCounts.get(t.slug) ?? 0;
    const articles = articleCounts.get(t.slug) ?? 0;
    const products = productCounts.get(t.slug) ?? 0;
    return {
      id: t.id,
      slug: t.slug,
      nameFa: t.nameFa,
      nameEn: t.nameEn,
      group: t.group,
      usage: { recipes, articles, products, total: recipes + articles + products },
      createdAt: t.createdAt.toISOString(),
    };
  });
}

/** Apply the canonical bilingual taxonomy without touching content links. */
export async function syncCanonicalTags(): Promise<{ created: number; total: number }> {
  const existingSlugs = new Set(
    (await db.tag.findMany({ select: { slug: true } })).map((tag) => tag.slug),
  );
  let created = 0;
  let total = 0;
  const groups = tagGroupSeed as unknown as Record<string, [string, string, string][]>;

  for (const [group, tags] of Object.entries(groups)) {
    for (const [slug, nameFa, nameEn] of tags) {
      await db.tag.upsert({
        where: { slug },
        create: { slug, nameFa, nameEn, group },
        update: { nameFa, nameEn, group },
      });
      if (!existingSlugs.has(slug)) created++;
      total++;
    }
  }

  revalidateContent();
  return { created, total };
}

export async function createTagFull(input: {
  nameFa: string;
  nameEn?: string;
  slug?: string;
  group?: string | null;
}): Promise<TagWithUsage["id"]> {
  const base = slugifyEn(input.slug || input.nameEn || input.nameFa);
  let slug = base || `tag-${Date.now().toString(36)}`;
  let n = 2;
  while (await db.tag.findUnique({ where: { slug }, select: { id: true } })) {
    slug = `${base}-${n}`;
    n += 1;
  }
  const t = await db.tag.create({
    data: {
      slug,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn?.trim() || input.nameFa.trim(),
      group: input.group ?? null,
    },
    select: { id: true },
  });
  revalidateContent({ tags: [slug] });
  return t.id;
}

export async function updateTag(
  id: string,
  data: { nameFa?: string; nameEn?: string; slug?: string; group?: string | null },
): Promise<boolean> {
  const patch: Record<string, unknown> = {};
  if (data.nameFa?.trim()) patch.nameFa = data.nameFa.trim();
  if (data.nameEn?.trim()) patch.nameEn = data.nameEn.trim();
  if (data.group !== undefined) patch.group = data.group;
  if (data.slug?.trim()) {
    const wanted = slugifyEn(data.slug);
    if (!wanted) return false;
    const clash = await db.tag.findUnique({ where: { slug: wanted }, select: { id: true } });
    if (clash && clash.id !== id) return false;
    patch.slug = wanted;
  }
  if (Object.keys(patch).length === 0) return true;
  try {
    await db.tag.update({ where: { id }, data: patch });
    revalidateContent(); // tag pages + sitemap
    return true;
  } catch {
    return false;
  }
}

/** Delete with in-use policy decided by the CALLER (API passes force). */
export async function deleteTag(id: string, force: boolean): Promise<
  { ok: true } | { ok: false; reason: "in_use"; usage: TagWithUsage["usage"] } | { ok: false; reason: "not_found" }
> {
  const tag = await db.tag.findUnique({ where: { id } });
  if (!tag) return { ok: false, reason: "not_found" };
  const [recipes, articles, products] = await Promise.all([
    db.recipe.count({ where: { tagSlugs: { array_contains: tag.slug } } }),
    db.article.count({ where: { tagSlugs: { array_contains: tag.slug } } }),
    db.product.count({ where: { tagSlugs: { array_contains: tag.slug } } }),
  ]);
  const usage = { recipes, articles, products, total: recipes + articles + products };
  if (usage.total > 0 && !force) {
    return { ok: false, reason: "in_use", usage };
  }
  const slug = tag.slug;
  // detach everywhere, then delete (m2m rows cascade automatically on delete)
  await db.$transaction(
    async (tx) => {
      await tx.tag.delete({ where: { id } });
      // scrub the ordered tagSlugs caches on every content row
      const [recipeRows, articleRows, productRows] = await Promise.all([
        tx.recipe.findMany({
          where: { tagSlugs: { array_contains: slug } },
          select: { id: true, tagSlugs: true },
        }),
        tx.article.findMany({
          where: { tagSlugs: { array_contains: slug } },
          select: { id: true, tagSlugs: true },
        }),
        tx.product.findMany({
          where: { tagSlugs: { array_contains: slug } },
          select: { id: true, tagSlugs: true },
        }),
      ]);
      await Promise.all([
        ...recipeRows.map((row) =>
          tx.recipe.update({
            where: { id: row.id },
            data: { tagSlugs: ((row.tagSlugs as string[] | null) ?? []).filter((s) => s !== slug) },
          }),
        ),
        ...articleRows.map((row) =>
          tx.article.update({
            where: { id: row.id },
            data: { tagSlugs: ((row.tagSlugs as string[] | null) ?? []).filter((s) => s !== slug) },
          }),
        ),
        ...productRows.map((row) =>
          tx.product.update({
            where: { id: row.id },
            data: { tagSlugs: ((row.tagSlugs as string[] | null) ?? []).filter((s) => s !== slug) },
          }),
        ),
      ]);
    },
    TX_OPTS,
  );
  revalidateContent({ tags: [slug] });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* INGREDIENTS — (functions defined with the ONT1 type above)          */
/* ------------------------------------------------------------------ */

/**
 * Delete ingredient — BLOCKED while formula rows reference it (would break
 * the Bread Builder math history). Detach first (owner decision), then delete.
 */
export async function deleteIngredient(id: string): Promise<
  { ok: true } | { ok: false; reason: "in_use"; usageCount: number } | { ok: false; reason: "not_found" }
> {
  const ingredient = await db.ingredient.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!ingredient) return { ok: false, reason: "not_found" };
  if (ingredient._count.items > 0) {
    return { ok: false, reason: "in_use", usageCount: ingredient._count.items };
  }
  await db.ingredient.delete({ where: { id } });
  revalidateContent();
  return { ok: true };
}

export type MergeIngredientsResult =
  | { ok: true; movedItems: number; mergedItems: number; skippedUnitConflicts: number }
  | { ok: false; reason: "same_ingredient" | "not_found" };

/**
 * Merge a duplicate ingredient (`sourceId`) into a canonical ingredient (`targetId`):
 * reassigns FormulaItem references (summing same-unit duplicates, dropping unit conflicts),
 * unions verticals onto target, and deletes source inside one transaction.
 */
export async function mergeIngredients(
  sourceId: string,
  targetId: string,
): Promise<MergeIngredientsResult> {
  if (sourceId === targetId) return { ok: false, reason: "same_ingredient" };

  const result = await db.$transaction(async (tx) => {
    const [source, target] = await Promise.all([
      tx.ingredient.findUnique({
        where: { id: sourceId },
        include: { verticals: { select: { id: true } } },
      }),
      tx.ingredient.findUnique({
        where: { id: targetId },
        include: { verticals: { select: { id: true } } },
      }),
    ]);
    if (!source || !target) return { ok: false, reason: "not_found" } as const;

    const sourceItems = await tx.formulaItem.findMany({
      where: { ingredientId: sourceId },
      select: { id: true, variationId: true, bakersPct: true, unit: true },
    });

    let movedItems = 0;
    let mergedItems = 0;
    let skippedUnitConflicts = 0;

    for (const item of sourceItems) {
      const existing = await tx.formulaItem.findFirst({
        where: { variationId: item.variationId, ingredientId: targetId },
        select: { id: true, bakersPct: true, unit: true },
      });
      if (!existing) {
        await tx.formulaItem.update({
          where: { id: item.id },
          data: { ingredientId: targetId },
        });
        movedItems += 1;
      } else if (existing.unit === item.unit) {
        await tx.formulaItem.update({
          where: { id: existing.id },
          data: { bakersPct: Number((existing.bakersPct + item.bakersPct).toFixed(3)) },
        });
        await tx.formulaItem.delete({ where: { id: item.id } });
        mergedItems += 1;
      } else {
        await tx.formulaItem.delete({ where: { id: item.id } });
        skippedUnitConflicts += 1;
      }
    }

    const targetVerticalIds = new Set(target.verticals.map((v) => v.id));
    const missingVerticalIds = source.verticals
      .map((v) => v.id)
      .filter((id) => !targetVerticalIds.has(id));
    if (missingVerticalIds.length > 0) {
      await tx.ingredient.update({
        where: { id: targetId },
        data: { verticals: { connect: missingVerticalIds.map((id) => ({ id })) } },
      });
    }

    await tx.ingredient.delete({ where: { id: sourceId } });

    return { ok: true, movedItems, mergedItems, skippedUnitConflicts } as const;
  });

  if (result.ok) revalidateContent();
  return result;
}
