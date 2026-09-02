import { db } from "@/lib/db";
import { revalidateContent } from "@/lib/revalidate-content";
import { slugifyEn } from "@/lib/repositories/recipes";

/**
 * Admin repository — TAXONOMY (R4b-2): full Tags + Ingredients managers.
 *
 * IS_FLOUR / IS_WATER DERIVATION (owner-confirmed, R4b-2): there are NO
 * per-ingredient flag columns — `is_flour` ≡ (type === "flour") and
 * `is_water` ≡ (type === "water"). The Bread Builder AND this manager both
 * read the same registry `type`, so they can never drift. Registry `type`
 * is the single source of truth.
 *
 * Canonical water factors (water 1.00 / milk 0.87 / yogurt 0.85 / egg 0.75)
 * are SUGGESTIONS in the manager UI (placeholders) — the real values live
 * in the registry rows themselves and are edited here.
 */

export type TagWithUsage = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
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
  usageCount: number; // formula rows referencing it
  createdAt: string;
};

const TX_OPTS = { maxWait: 30_000, timeout: 120_000 } as const;

/* ------------------------------------------------------------------ */
/* TAGS                                                                */
/* ------------------------------------------------------------------ */

export async function listTagsWithUsage(): Promise<TagWithUsage[]> {
  const rows = await db.tag.findMany({ orderBy: { createdAt: "asc" } });

  // usage = tagSlugs JSON caches — the SAME source the public mapper and
  // tag pages read (the implicit m2m is seed-era and NOT authoritative)
  const usageFor = async (slug: string) => {
    const [recipes, articles, products] = await Promise.all([
      db.recipe.count({ where: { tagSlugs: { array_contains: slug } } }),
      db.article.count({ where: { tagSlugs: { array_contains: slug } } }),
      db.product.count({ where: { tagSlugs: { array_contains: slug } } }),
    ]);
    return { recipes, articles, products, total: recipes + articles + products };
  };

  return Promise.all(
    rows.map(async (t) => ({
      id: t.id,
      slug: t.slug,
      nameFa: t.nameFa,
      nameEn: t.nameEn,
      usage: await usageFor(t.slug),
      createdAt: t.createdAt.toISOString(),
    })),
  );
}

export async function createTagFull(input: {
  nameFa: string;
  nameEn?: string;
  slug?: string;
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
    },
    select: { id: true },
  });
  revalidateContent({ tags: [slug] });
  return t.id;
}

export async function updateTag(
  id: string,
  data: { nameFa?: string; nameEn?: string; slug?: string },
): Promise<boolean> {
  const patch: Record<string, unknown> = {};
  if (data.nameFa?.trim()) patch.nameFa = data.nameFa.trim();
  if (data.nameEn?.trim()) patch.nameEn = data.nameEn.trim();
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
      const recipeRows = await tx.recipe.findMany({
        where: { tagSlugs: { array_contains: slug } },
        select: { id: true, tagSlugs: true },
      });
      for (const row of recipeRows) {
        await tx.recipe.update({
          where: { id: row.id },
          data: { tagSlugs: ((row.tagSlugs as string[] | null) ?? []).filter((s) => s !== slug) },
        });
      }
      const articleRows = await tx.article.findMany({
        where: { tagSlugs: { array_contains: slug } },
        select: { id: true, tagSlugs: true },
      });
      for (const row of articleRows) {
        await tx.article.update({
          where: { id: row.id },
          data: { tagSlugs: ((row.tagSlugs as string[] | null) ?? []).filter((s) => s !== slug) },
        });
      }
      const productRows = await tx.product.findMany({
        where: { tagSlugs: { array_contains: slug } },
        select: { id: true, tagSlugs: true },
      });
      for (const row of productRows) {
        await tx.product.update({
          where: { id: row.id },
          data: { tagSlugs: ((row.tagSlugs as string[] | null) ?? []).filter((s) => s !== slug) },
        });
      }
    },
    TX_OPTS,
  );
  revalidateContent({ tags: [slug] });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* INGREDIENTS                                                         */
/* ------------------------------------------------------------------ */

export async function listIngredientsWithUsage(): Promise<IngredientWithUsage[]> {
  const rows = await db.ingredient.findMany({
    orderBy: [{ type: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { items: true } } },
  });
  return rows.map((g) => ({
    id: g.id,
    nameFa: g.nameFa,
    nameEn: g.nameEn,
    type: g.type,
    waterFactor: g.waterFactor,
    unit: g.unit,
    usageCount: g._count.items,
    createdAt: g.createdAt.toISOString(),
  }));
}

export async function updateIngredient(
  id: string,
  data: {
    nameFa?: string;
    nameEn?: string;
    type?: string;
    waterFactor?: number;
    unit?: string | null;
  },
): Promise<{ ok: true } | { ok: false; reason: "not_found" }> {
  const patch: Record<string, unknown> = {};
  if (data.nameFa?.trim()) patch.nameFa = data.nameFa.trim();
  if (data.nameEn?.trim()) patch.nameEn = data.nameEn.trim();
  if (data.type?.trim()) patch.type = data.type.trim();
  if (typeof data.waterFactor === "number") patch.waterFactor = data.waterFactor;
  if (data.unit !== undefined) patch.unit = data.unit?.trim() || null;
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
export async function createIngredientFull(input: {
  nameFa: string;
  nameEn?: string;
  type: string;
  waterFactor?: number;
  unit?: string | null;
}): Promise<IngredientWithUsage> {
  const idBase =
    slugifyEn(input.nameEn || input.nameFa) || `ing-${Date.now().toString(36)}`;
  let id = idBase;
  let n = 2;
  while (await db.ingredient.findUnique({ where: { id }, select: { id: true } })) {
    id = `${idBase}-${n}`;
    n += 1;
  }
  const g = await db.ingredient.create({
    data: {
      id,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn?.trim() || input.nameFa.trim(),
      type: input.type,
      waterFactor: input.waterFactor ?? 1.0,
      unit: input.unit?.trim() || null,
    },
    include: { _count: { select: { items: true } } },
  });
  return {
    id: g.id,
    nameFa: g.nameFa,
    nameEn: g.nameEn,
    type: g.type,
    waterFactor: g.waterFactor,
    unit: g.unit,
    usageCount: g._count.items,
    createdAt: g.createdAt.toISOString(),
  };
}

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
