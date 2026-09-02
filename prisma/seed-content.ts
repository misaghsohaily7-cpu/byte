/**
 * BYTE — R3-M Step: `bun run db:seed-content`
 *
 * Reads src/data/*.json (the editing source until the R4 admin exists)
 * and upserts EVERYTHING into PostgreSQL — zod-validated, idempotent,
 * prints final counts.
 *
 * Two runtime modes (single source of truth = prisma/schema.prisma):
 * - PG_SEED_URL set  → scratch client (node_modules/.prisma-pg-seed) —
 *   used pre-flip while the live @prisma/client still targets SQLite.
 * - PG_SEED_URL unset → default @prisma/client (Postgres, post-flip).
 *
 * Run:  PG_SEED_URL='postgresql://…' bun prisma/seed-content.ts   (pre-flip)
 *   or  bun run db:seed-content                                   (post-flip)
 */
import { z } from "zod";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/* ---------- client selection (see header) ---------- */
const scratchPath = "../node_modules/.prisma-pg-seed/client";
let PrismaCtor: any;
if (process.env.PG_SEED_URL) {
  ({ PrismaClient: PrismaCtor } = await import(scratchPath));
  console.log("mode: PRE-FLIP scratch client (PG_SEED_URL)");
} else {
  ({ PrismaClient: PrismaCtor } = await import("@prisma/client"));
  console.log("mode: default client (DATABASE_URL → Postgres)");
}
const db: any = new PrismaCtor({ log: [] });

/* ---------- data loading ---------- */
const here = dirname(fileURLToPath(import.meta.url));
const data = (f: string) =>
  JSON.parse(readFileSync(resolve(here, "../src/data", f), "utf8"));

/* ---------- zod schemas (mirror src/data/types.ts 1:1) ---------- */
const s = z.string();
const stepBlock = z.object({
  text_fa: s,
  text_en: s,
  image: s.optional(),
  timer_min: z.number().optional(),
  is_pro_tip: z.boolean().optional(),
});
const formulaItem = z.object({
  ingredient: s,
  bakers_pct: z.number(),
  is_flour: z.boolean().optional(),
  is_water: z.boolean().optional(),
});
const variation = z.object({
  slug: s,
  name_fa: s,
  name_en: s,
  formula: z.object({
    target: z.object({
      pieces: z.number().int(),
      weight_per_piece_g: z.number(),
    }),
    items: z.array(formulaItem),
  }),
  fermentation: z.object({
    time_h: z.number(),
    temp_c: z.number(),
    type: s,
  }),
  steps: z.array(stepBlock),
  source: s,
});
const verticalZ = z.object({
  id: s, name_fa: s, name_en: s, color: s, tagline_fa: s, tagline_en: s,
});
const ingredientZ = z.object({
  id: s, name_fa: s, name_en: s, type: s,
});
const tagZ = z.object({ id: s, slug: s, name_fa: s, name_en: s });
const recipeZ = z.object({
  slug: s, title_fa: s, title_en: s, vertical: s, category: s,
  difficulty: s, prep_min: z.number().int(), cook_min: z.number().int(),
  description_fa: s, description_en: s,
  story_fa: z.array(s), story_en: z.array(s),
  image: s, tags: z.array(s), featured: z.boolean().optional(),
  variations: z.array(variation),
  related_recipe_ids: z.array(s),
  related_article_ids: z.array(s),
  related_product_ids: z.array(s),
});
const articleZ = z.object({
  slug: s, title_fa: s, title_en: s,
  excerpt_fa: s, excerpt_en: s,
  body_fa: z.array(s), body_en: z.array(s),
  cover: s, vertical: s, tags: z.array(s),
  related_recipe_ids: z.array(s),
  related_article_ids: z.array(s),
  related_product_ids: z.array(s),
  publish_date: s,
});
const productZ = z.object({
  slug: s, name_fa: s, name_en: s,
  blurb_fa: s, blurb_en: s,
  price_fa: s.optional(), price_en: s.optional(),
  image: s.optional(), vertical: s.optional(),
  published: z.boolean(), tags: z.array(s),
  related_recipe_ids: z.array(s),
  related_article_ids: z.array(s),
  related_product_ids: z.array(s),
});

function parseAll<T>(name: string, schema: z.ZodType<T>, rows: unknown[]): T[] {
  return rows.map((row, i) => {
    try {
      return schema.parse(row);
    } catch (err) {
      console.error(`VALIDATION FAILED: ${name}[${i}]`);
      throw err;
    }
  });
}

/* ---------- seeding (idempotent upserts) ---------- */
async function main() {
  const verticals = parseAll("vertical", verticalZ, data("verticals.json"));
  const ingredients = parseAll("ingredient", ingredientZ, data("ingredients.json"));
  const tags = parseAll("tag", tagZ, data("tags.json"));
  const recipes = parseAll("recipe", recipeZ, data("recipes.json"));
  const articles = parseAll("article", articleZ, data("articles.json"));
  const products = parseAll("product", productZ, data("products.json"));

  for (const v of verticals) {
    await db.vertical.upsert({
      where: { id: v.id },
      update: { nameFa: v.name_fa, nameEn: v.name_en, color: v.color, taglineFa: v.tagline_fa, taglineEn: v.tagline_en },
      create: { id: v.id, nameFa: v.name_fa, nameEn: v.name_en, color: v.color, taglineFa: v.tagline_fa, taglineEn: v.tagline_en },
    });
  }

  for (const g of ingredients) {
    await db.ingredient.upsert({
      where: { id: g.id },
      update: { nameFa: g.name_fa, nameEn: g.name_en, type: g.type },
      create: { id: g.id, nameFa: g.name_fa, nameEn: g.name_en, type: g.type },
    });
  }

  for (const t of tags) {
    await db.tag.upsert({
      where: { slug: t.slug },
      update: { nameFa: t.name_fa, nameEn: t.name_en },
      create: { slug: t.slug, nameFa: t.name_fa, nameEn: t.name_en },
    });
  }

  for (const r of recipes) {
    const tagSet = { set: r.tags.map((slug) => ({ slug })) };
    const tagConnect = { connect: r.tags.map((slug) => ({ slug })) };
    const base = {
      verticalId: r.vertical,
      category: r.category,
      titleFa: r.title_fa,
      titleEn: r.title_en,
      descriptionFa: r.description_fa,
      descriptionEn: r.description_en,
      storyFa: r.story_fa,
      storyEn: r.story_en,
      image: r.image,
      difficulty: r.difficulty,
      prepMin: r.prep_min,
      cookMin: r.cook_min,
      featured: r.featured ?? false,
      published: true,
      isPro: false,
      statusFa: "published",
      statusEn: "published",
      tagSlugs: r.tags,
      relatedRecipeIds: r.related_recipe_ids,
      relatedArticleIds: r.related_article_ids,
      relatedProductIds: r.related_product_ids,
    };
    const recipeRow = await db.recipe.upsert({
      where: { slug: r.slug },
      update: { ...base, tags: tagSet },
      create: { ...base, slug: r.slug, tags: tagConnect },
    });

    for (const [vi, v] of r.variations.entries()) {
      const fields = {
        nameFa: v.name_fa,
        nameEn: v.name_en,
        source: v.source,
        targetPieces: v.formula.target.pieces,
        targetWeightPerPieceG: v.formula.target.weight_per_piece_g,
        fermentType: v.fermentation.type,
        fermentHours: v.fermentation.time_h,
        fermentTempC: v.fermentation.temp_c,
        steps: v.steps,
        published: true,
        isPro: false,
        statusFa: "published",
        statusEn: "published",
      };
      const itemsCreate = {
        create: v.formula.items.map((it, i) => ({
          ingredientId: it.ingredient,
          bakersPct: it.bakers_pct,
          isFlour: it.is_flour ?? false,
          isWater: it.is_water ?? false,
          order: i,
        })),
      };
      const itemsUpdate = { deleteMany: {}, ...itemsCreate };
      await db.recipeVariation.upsert({
        where: { recipeId_slug: { recipeId: recipeRow.id, slug: v.slug } },
        update: { ...fields, items: itemsUpdate },
        create: { ...fields, recipeId: recipeRow.id, slug: v.slug, items: itemsCreate },
      });
    }
  }

  for (const a of articles) {
    const base = {
      verticalId: a.vertical,
      titleFa: a.title_fa,
      titleEn: a.title_en,
      excerptFa: a.excerpt_fa,
      excerptEn: a.excerpt_en,
      bodyFa: a.body_fa,
      bodyEn: a.body_en,
      cover: a.cover,
      publishDate: new Date(a.publish_date),
      published: true,
      isPro: false,
      statusFa: "published",
      statusEn: "published",
      tagSlugs: a.tags,
      relatedRecipeIds: a.related_recipe_ids,
      relatedArticleIds: a.related_article_ids,
      relatedProductIds: a.related_product_ids,
    };
    const tagSet = { set: a.tags.map((slug) => ({ slug })) };
    const tagConnect = { connect: a.tags.map((slug) => ({ slug })) };
    await db.article.upsert({
      where: { slug: a.slug },
      update: { ...base, tags: tagSet },
      create: { ...base, slug: a.slug, tags: tagConnect },
    });
  }

  for (const p of products) {
    const base = {
      verticalId: p.vertical ?? null,
      nameFa: p.name_fa,
      nameEn: p.name_en,
      blurbFa: p.blurb_fa,
      blurbEn: p.blurb_en,
      priceFa: p.price_fa ?? null,
      priceEn: p.price_en ?? null,
      image: p.image ?? null,
      published: p.published,
      isPro: false,
      statusFa: "published",
      statusEn: "published",
      tagSlugs: p.tags,
      relatedRecipeIds: p.related_recipe_ids,
      relatedArticleIds: p.related_article_ids,
      relatedProductIds: p.related_product_ids,
    };
    const tagSet = { set: p.tags.map((slug) => ({ slug })) };
    const tagConnect = { connect: p.tags.map((slug) => ({ slug })) };
    await db.product.upsert({
      where: { slug: p.slug },
      update: { ...base, tags: tagSet },
      create: { ...base, slug: p.slug, tags: tagConnect },
    });
  }

  /* ProductVariant + Category: model exists per R3-M spec; data imports later. */

  const count = async (label: string, fn: () => Promise<number>) =>
    console.log(`${label.padEnd(16)} ${await fn()}`);
  console.log("--- POSTGRES COUNTS AFTER SEED ---");
  await count("Vertical", () => db.vertical.count());
  await count("Ingredient", () => db.ingredient.count());
  await count("Tag", () => db.tag.count());
  await count("Recipe", () => db.recipe.count());
  await count("RecipeVariation", () => db.recipeVariation.count());
  await count("FormulaItem", () => db.formulaItem.count());
  await count("Article", () => db.article.count());
  await count("Product", () => db.product.count());
  await count("ProductVariant", () => db.productVariant.count());
  await count("Category", () => db.category.count());

  await db.$disconnect();
}

main().catch((err) => {
  console.error("SEED FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
