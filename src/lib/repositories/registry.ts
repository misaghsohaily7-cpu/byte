import { db } from "@/lib/db";
import { revalidateContent } from "@/lib/revalidate-content";
import {
  deleteIngredient,
  deleteTag,
  listIngredientsWithUsage,
  updateIngredient,
  type IngredientWithUsage,
} from "@/lib/repositories/taxonomy";

/**
 * Admin repository — REGISTRY (B5): Tags / Ingredients / Verticals CRUD
 * for /admin/registry.
 *
 * NATURAL KEYS ARE IMMUTABLE: Tag.slug, Ingredient.id, Vertical.id are URL
 * and formula references — the create path sets them EXACTLY as provided
 * (no auto-suffixing, unlike the R4b create-on-type helpers in
 * taxonomy.ts); the update path never touches them.
 *
 * DELETE SAFETY: every delete re-checks live relation counts and refuses
 * with a specific reason code instead of deleting:
 *   - tag: tagSlugs JSON caches (public mapper source) AND the implicit
 *     m2m (drift guard — taxonomy.deleteTag only knows the JSON side)
 *   - ingredient: FormulaItem rows (taxonomy.deleteIngredient)
 *   - vertical: recipes/articles/products FK relations
 * Registry mutations fire the full revalidateContent() sweep (tag pages,
 * formula math, world cards all embed registry data).
 */

const TX_OPTS = { maxWait: 30_000, timeout: 120_000 } as const;

/* ------------------------------------------------------------------ */
/* Types (client-facing shapes)                                        */
/* ------------------------------------------------------------------ */

export type RegistryTag = {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  /** T1 — group token (main-ingredient | season | …); null = ungrouped */
  group: string | null;
  usage: { recipes: number; articles: number; products: number; total: number };
  createdAt: string;
};

export type RegistryIngredient = IngredientWithUsage;

export type RegistryVertical = {
  id: string;
  nameFa: string;
  nameEn: string;
  color: string;
  taglineFa: string;
  taglineEn: string;
  usage: { recipes: number; articles: number; products: number; total: number };
  createdAt: string;
};

/* ------------------------------------------------------------------ */
/* TAGS                                                                */
/* ------------------------------------------------------------------ */

export async function listRegistryTags(): Promise<RegistryTag[]> {
  const rows = await db.tag.findMany({ orderBy: { createdAt: "asc" } });
  return Promise.all(
    rows.map(async (t) => {
      const [recipes, articles, products] = await Promise.all([
        db.recipe.count({ where: { tagSlugs: { array_contains: t.slug } } }),
        db.article.count({ where: { tagSlugs: { array_contains: t.slug } } }),
        db.product.count({ where: { tagSlugs: { array_contains: t.slug } } }),
      ]);
      return {
        id: t.id,
        slug: t.slug,
        nameFa: t.nameFa,
        nameEn: t.nameEn,
        group: t.group,
        usage: { recipes, articles, products, total: recipes + articles + products },
        createdAt: t.createdAt.toISOString(),
      };
    }),
  );
}

/** Explicit-slug create — the registry contract (no auto-suffix surprises). */
export async function createRegistryTag(input: {
  slug: string;
  nameFa: string;
  nameEn: string;
}): Promise<
  { ok: true; tag: RegistryTag } | { ok: false; code: "slug_taken" }
> {
  const existing = await db.tag.findUnique({ where: { slug: input.slug }, select: { id: true } });
  if (existing) return { ok: false, code: "slug_taken" };
  const row = await db.tag.create({
    data: {
      slug: input.slug,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn.trim(),
    },
  });
  revalidateContent({ tags: [row.slug] });
  return {
    ok: true,
    tag: {
      id: row.id,
      slug: row.slug,
      nameFa: row.nameFa,
      nameEn: row.nameEn,
      group: row.group,
      usage: { recipes: 0, articles: 0, products: 0, total: 0 },
      createdAt: row.createdAt.toISOString(),
    },
  };
}

/** Names only — the natural key (slug) is immutable after creation. */
export async function updateRegistryTag(
  slug: string,
  data: { nameFa: string; nameEn: string },
): Promise<{ ok: true; tag: RegistryTag } | { ok: false; code: "not_found" }> {
  const existing = await db.tag.findUnique({ where: { slug } });
  if (!existing) return { ok: false, code: "not_found" };
  const row = await db.tag.update({
    where: { slug },
    data: { nameFa: data.nameFa.trim(), nameEn: data.nameEn.trim() },
  });
  revalidateContent({ tags: [row.slug] });
  const [recipes, articles, products] = await Promise.all([
    db.recipe.count({ where: { tagSlugs: { array_contains: row.slug } } }),
    db.article.count({ where: { tagSlugs: { array_contains: row.slug } } }),
    db.product.count({ where: { tagSlugs: { array_contains: row.slug } } }),
  ]);
  return {
    ok: true,
    tag: {
      id: row.id,
      slug: row.slug,
      nameFa: row.nameFa,
      nameEn: row.nameEn,
      group: row.group,
      usage: { recipes, articles, products, total: recipes + articles + products },
      createdAt: row.createdAt.toISOString(),
    },
  };
}

/**
 * Delete with UNION safety: tagSlugs JSON caches (what the public mapper
 * reads) OR the implicit m2m (drift guard). Either > 0 → tag_in_use.
 */
export async function deleteRegistryTag(slug: string): Promise<
  | { ok: true }
  | { ok: false; code: "tag_in_use"; usage: RegistryTag["usage"] }
  | { ok: false; code: "not_found" }
> {
  const tag = await db.tag.findUnique({
    where: { slug },
    include: {
      _count: { select: { recipes: true, articles: true, products: true } },
    },
  });
  if (!tag) return { ok: false, code: "not_found" };

  const [recipes, articles, products] = await Promise.all([
    db.recipe.count({ where: { tagSlugs: { array_contains: tag.slug } } }),
    db.article.count({ where: { tagSlugs: { array_contains: tag.slug } } }),
    db.product.count({ where: { tagSlugs: { array_contains: tag.slug } } }),
  ]);
  const usage = {
    recipes: Math.max(recipes, tag._count.recipes),
    articles: Math.max(articles, tag._count.articles),
    products: Math.max(products, tag._count.products),
    total: 0,
  };
  usage.total = usage.recipes + usage.articles + usage.products;
  if (usage.total > 0) {
    return { ok: false, code: "tag_in_use", usage };
  }

  // both layers clean — delegate to the taxonomy deleter (transactional
  // scrub is a no-op at zero usage, kept for defense in depth). The
  // taxonomy deleter addresses tags by cuid, so resolve it here.
  const bySlug = await db.tag.findUnique({ where: { slug }, select: { id: true } });
  if (!bySlug) return { ok: false, code: "not_found" };
  const result = await deleteTag(bySlug.id, false);
  if (result.ok) return { ok: true };
  if (result.reason === "in_use") return { ok: false, code: "tag_in_use", usage: result.usage };
  return { ok: false, code: "not_found" };
}

/* ------------------------------------------------------------------ */
/* INGREDIENTS — list/update/delete delegate to taxonomy.ts (its       */
/* FormulaItem in-use guard is exactly the B5 contract); create is      */
/* registry-specific (explicit natural key).                            */
/* ------------------------------------------------------------------ */

export async function listRegistryIngredients(): Promise<RegistryIngredient[]> {
  return listIngredientsWithUsage();
}

export async function createRegistryIngredient(input: {
  id: string;
  nameFa: string;
  nameEn: string;
  type: string;
  waterFactor: number;
  unit: string | null;
}): Promise<{ ok: true; ingredient: RegistryIngredient } | { ok: false; code: "id_taken" }> {
  const existing = await db.ingredient.findUnique({ where: { id: input.id }, select: { id: true } });
  if (existing) return { ok: false, code: "id_taken" };
  const g = await db.ingredient.create({
    data: {
      id: input.id,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn.trim(),
      type: input.type,
      waterFactor: input.waterFactor,
      unit: input.unit?.trim() || null,
    },
    include: { _count: { select: { items: true } } },
  });
  revalidateContent();
  return {
    ok: true,
    ingredient: {
      id: g.id,
      nameFa: g.nameFa,
      nameEn: g.nameEn,
      type: g.type,
      waterFactor: g.waterFactor,
      unit: g.unit,
      usageCount: g._count.items,
      createdAt: g.createdAt.toISOString(),
    },
  };
}

export async function updateRegistryIngredient(
  id: string,
  data: {
    nameFa: string;
    nameEn: string;
    type: string;
    waterFactor: number;
    unit: string | null;
  },
): Promise<{ ok: true; ingredient: RegistryIngredient } | { ok: false; code: "not_found" }> {
  // taxonomy.updateIngredient never touches the id (immutable) and
  // revalidates the content surface
  const result = await updateIngredient(id, data);
  if (!result.ok) return { ok: false, code: "not_found" };
  const g = await db.ingredient.findUnique({
    where: { id },
    include: { _count: { select: { items: true } } },
  });
  if (!g) return { ok: false, code: "not_found" };
  return {
    ok: true,
    ingredient: {
      id: g.id,
      nameFa: g.nameFa,
      nameEn: g.nameEn,
      type: g.type,
      waterFactor: g.waterFactor,
      unit: g.unit,
      usageCount: g._count.items,
      createdAt: g.createdAt.toISOString(),
    },
  };
}

export async function deleteRegistryIngredient(id: string): Promise<
  | { ok: true }
  | { ok: false; code: "ingredient_in_use"; usageCount: number }
  | { ok: false; code: "not_found" }
> {
  const result = await deleteIngredient(id);
  if (result.ok) return { ok: true };
  if (result.reason === "in_use") {
    return { ok: false, code: "ingredient_in_use", usageCount: result.usageCount };
  }
  return { ok: false, code: "not_found" };
}

/* ------------------------------------------------------------------ */
/* VERTICALS                                                           */
/* ------------------------------------------------------------------ */

export async function listRegistryVerticals(): Promise<RegistryVertical[]> {
  const rows = await db.vertical.findMany({
    orderBy: { createdAt: "asc" },
    include: { _count: { select: { recipes: true, articles: true, products: true } } },
  });
  return rows.map((v) => ({
    id: v.id,
    nameFa: v.nameFa,
    nameEn: v.nameEn,
    color: v.color,
    taglineFa: v.taglineFa,
    taglineEn: v.taglineEn,
    usage: {
      recipes: v._count.recipes,
      articles: v._count.articles,
      products: v._count.products,
      total: v._count.recipes + v._count.articles + v._count.products,
    },
    createdAt: v.createdAt.toISOString(),
  }));
}

export async function createRegistryVertical(input: {
  id: string;
  nameFa: string;
  nameEn: string;
  color: string;
  taglineFa: string;
  taglineEn: string;
}): Promise<{ ok: true; vertical: RegistryVertical } | { ok: false; code: "id_taken" }> {
  const existing = await db.vertical.findUnique({ where: { id: input.id }, select: { id: true } });
  if (existing) return { ok: false, code: "id_taken" };
  const v = await db.vertical.create({
    data: {
      id: input.id,
      nameFa: input.nameFa.trim(),
      nameEn: input.nameEn.trim(),
      color: input.color,
      taglineFa: input.taglineFa.trim(),
      taglineEn: input.taglineEn.trim(),
    },
    include: { _count: { select: { recipes: true, articles: true, products: true } } },
  });
  revalidateContent();
  return {
    ok: true,
    vertical: {
      id: v.id,
      nameFa: v.nameFa,
      nameEn: v.nameEn,
      color: v.color,
      taglineFa: v.taglineFa,
      taglineEn: v.taglineEn,
      usage: {
        recipes: v._count.recipes,
        articles: v._count.articles,
        products: v._count.products,
        total: v._count.recipes + v._count.articles + v._count.products,
      },
      createdAt: v.createdAt.toISOString(),
    },
  };
}

/** id immutable — only names/color/taglines are editable. */
export async function updateRegistryVertical(
  id: string,
  data: {
    nameFa: string;
    nameEn: string;
    color: string;
    taglineFa: string;
    taglineEn: string;
  },
): Promise<{ ok: true; vertical: RegistryVertical } | { ok: false; code: "not_found" }> {
  const existing = await db.vertical.findUnique({ where: { id } });
  if (!existing) return { ok: false, code: "not_found" };
  const v = await db.vertical.update({
    where: { id },
    data: {
      nameFa: data.nameFa.trim(),
      nameEn: data.nameEn.trim(),
      color: data.color,
      taglineFa: data.taglineFa.trim(),
      taglineEn: data.taglineEn.trim(),
    },
    include: { _count: { select: { recipes: true, articles: true, products: true } } },
  });
  revalidateContent();
  return {
    ok: true,
    vertical: {
      id: v.id,
      nameFa: v.nameFa,
      nameEn: v.nameEn,
      color: v.color,
      taglineFa: v.taglineFa,
      taglineEn: v.taglineEn,
      usage: {
        recipes: v._count.recipes,
        articles: v._count.articles,
        products: v._count.products,
        total: v._count.recipes + v._count.articles + v._count.products,
      },
      createdAt: v.createdAt.toISOString(),
    },
  };
}

export async function deleteRegistryVertical(id: string): Promise<
  | { ok: true }
  | { ok: false; code: "vertical_in_use"; usage: RegistryVertical["usage"] }
  | { ok: false; code: "not_found" }
> {
  const v = await db.vertical.findUnique({
    where: { id },
    include: { _count: { select: { recipes: true, articles: true, products: true } } },
  });
  if (!v) return { ok: false, code: "not_found" };
  const usage = {
    recipes: v._count.recipes,
    articles: v._count.articles,
    products: v._count.products,
    total: v._count.recipes + v._count.articles + v._count.products,
  };
  if (usage.total > 0) {
    return { ok: false, code: "vertical_in_use", usage };
  }
  await db.vertical.delete({ where: { id } });
  revalidateContent();
  return { ok: true };
}

/** The color-token set the public mapper (vertical-colors.ts) understands. */
export const VERTICAL_COLOR_TOKENS = ["mustard", "brand", "crust", "leaf", "olive"] as const;
export const INGREDIENT_TYPES = [
  "flour",
  "water",
  "salt",
  "leaven",
  "fat",
  "additive",
] as const;

void TX_OPTS;
