import { z } from "zod";
import { db } from "@/lib/db";
import { revalidateContent } from "@/lib/revalidate-content";
import { mirrorProductRecipeLinks } from "@/lib/repositories/products";
import type { ArticleBlock } from "@/data/types";

/**
 * JSON IMPORT ENGINE (R4c-2) — the owner's local AI pipeline → site bridge.
 *
 * SHAPE CONTRACT (owner-confirmed): recipes import in the EXACT
 * `prisma/seed-content.ts` shape (snake_case, formula.items[].ingredient =
 * registry id) — the JSON-era seed was retired in Rail 6; the shape is now
 * THE import contract. Articles may send bodies as legacy string[] OR blocks.
 *
 * POLICIES (owner-confirmed):
 *  - slug conflict → SKIP + report (idempotent imports)
 *  - every row validated SEPARATELY — one bad row never blocks the batch
 *  - registry references (vertical, ingredients, tags) are checked per row;
 *    unknown references = row error (never silently dropped)
 *  - all writes go through THIS module (it IS the import repository) —
 *    inserts replicate the seed logic 1:1 (ordered tagSlugs + m2m + formula
 *    items with order index) inside transactions with Neon timeouts
 */

const TX_OPTS = { maxWait: 30_000, timeout: 180_000 } as const;

export const IMPORT_TYPES = ["recipes", "articles", "products", "tags", "ingredients"] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];

/* ------------------------------------------------------------------ */
/* Schemas (JSON-era seed contract shape + R4c extensions)              */
/* ------------------------------------------------------------------ */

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
const variationZ = z.object({
  slug: s,
  name_fa: s,
  name_en: s,
  formula: z.object({
    target: z.object({ pieces: z.number().int(), weight_per_piece_g: z.number() }),
    items: z.array(formulaItem),
  }),
  fermentation: z.object({ time_h: z.number(), temp_c: z.number(), type: s }),
  steps: z.array(stepBlock),
  source: s,
});

const articleBlock: z.ZodType<ArticleBlock> = z.union([
  z.object({ type: z.literal("paragraph"), text: s }),
  z.object({
    type: z.literal("image"),
    src: s,
    alt_fa: s.optional(),
    alt_en: s.optional(),
  }),
]);

/** legacy string[] AND block arrays both accepted → normalized to blocks */
export const bodyBlocks = z
  .array(z.union([s, articleBlock]))
  .transform((arr): ArticleBlock[] =>
    arr.flatMap((entry) =>
      typeof entry === "string"
        ? entry.trim()
          ? [{ type: "paragraph" as const, text: entry }]
          : []
        : [entry],
    ),
  );

export const recipeSchema = z.object({
  slug: s,
  title_fa: s,
  title_en: s,
  vertical: s,
  category: s.optional().nullable(),
  difficulty: s,
  prep_min: z.number().int(),
  cook_min: z.number().int(),
  description_fa: s,
  description_en: s,
  story_fa: z.array(s),
  story_en: z.array(s),
  image: s,
  tags: z.array(s),
  featured: z.boolean().optional(),
  variations: z.array(variationZ).min(1),
  related_recipe_ids: z.array(s),
  related_article_ids: z.array(s),
  related_product_ids: z.array(s),
});

export const articleSchema = z.object({
  slug: s,
  title_fa: s,
  title_en: s,
  excerpt_fa: s,
  excerpt_en: s,
  body_fa: bodyBlocks,
  body_en: bodyBlocks,
  cover: s,
  vertical: s,
  tags: z.array(s),
  related_recipe_ids: z.array(s),
  related_article_ids: z.array(s),
  related_product_ids: z.array(s),
  publish_date: s,
});

export const productSchema = z.object({
  slug: s,
  name_fa: s,
  name_en: s,
  blurb_fa: s,
  blurb_en: s,
  price_fa: s.optional(),
  price_en: s.optional(),
  image: s.optional(),
  vertical: s.optional(),
  published: z.boolean(),
  tags: z.array(s),
  why_chose_fa: s.optional().nullable(),
  why_chose_en: s.optional().nullable(),
  in_stock: z.boolean().optional(),
  sku: s.optional().nullable(),
  category: s.optional().nullable(),
  related_recipe_ids: z.array(s),
  related_article_ids: z.array(s),
  related_product_ids: z.array(s),
});

export const tagSchema = z.object({
  slug: s,
  name_fa: s,
  name_en: s,
});

export const ingredientSchema = z.object({
  id: s,
  name_fa: s,
  name_en: s,
  type: s,
  water_factor: z.number().min(0).max(2).optional(),
  unit: s.optional().nullable(),
});

/* ------------------------------------------------------------------ */
/* Dry run                                                             */
/* ------------------------------------------------------------------ */

export type RowResult = {
  index: number;
  key: string; // slug / id for display
  ok: boolean;
  error?: string;
};

const SCHEMAS: Record<ImportType, z.ZodType> = {
  recipes: recipeSchema,
  articles: articleSchema,
  products: productSchema,
  tags: tagSchema,
  ingredients: ingredientSchema,
};

const keyOf = (type: ImportType, row: Record<string, unknown>): string =>
  String(row.slug ?? row.id ?? `row`);

export async function dryRunImport(
  type: ImportType,
  rows: unknown[],
): Promise<RowResult[]> {
  const schema = SCHEMAS[type];
  const results: RowResult[] = [];
  for (const [index, row] of rows.entries()) {
    if (!row || typeof row !== "object") {
      results.push({ index, key: String(index + 1), ok: false, error: "not an object" });
      continue;
    }
    const key = keyOf(type, row as Record<string, unknown>);
    const parsed = schema.safeParse(row);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      results.push({
        index,
        key,
        ok: false,
        error: `${issue.path.join(".") || "row"}: ${issue.message}`,
      });
      continue;
    }
    // registry-reference checks (per row, honest preview)
    if (type === "recipes" || type === "articles" || type === "products") {
      const data = parsed.data as { vertical?: string; tags?: string[] };
      if (data.vertical && !(await db.vertical.findUnique({ where: { id: data.vertical } }))) {
        results.push({ index, key, ok: false, error: `unknown vertical: ${data.vertical}` });
        continue;
      }
      if (data.tags?.length) {
        const found = await db.tag.findMany({
          where: { slug: { in: data.tags } },
          select: { slug: true },
        });
        const missing = data.tags.filter((t) => !found.some((f) => f.slug === t));
        if (missing.length) {
          results.push({ index, key, ok: false, error: `unknown tags: ${missing.join(", ")}` });
          continue;
        }
      }
    }
    if (type === "recipes") {
      const data = parsed.data as z.infer<typeof recipeSchema>;
      const ingIds = [
        ...new Set(data.variations.flatMap((v) => v.formula.items.map((i) => i.ingredient))),
      ];
      if (ingIds.length) {
        const found = await db.ingredient.findMany({
          where: { id: { in: ingIds } },
          select: { id: true },
        });
        const missing = ingIds.filter((i) => !found.some((f) => f.id === i));
        if (missing.length) {
          results.push({
            index,
            key,
            ok: false,
            error: `unknown ingredients: ${missing.join(", ")}`,
          });
          continue;
        }
      }
    }
    // slug conflict → SKIP policy (still "ok" — it will be skipped, not failed)
    const slug = key;
    const exists =
      type === "ingredients"
        ? await db.ingredient.findUnique({ where: { id: slug }, select: { id: true } })
        : type === "recipes"
          ? await db.recipe.findUnique({ where: { slug }, select: { id: true } })
          : type === "articles"
            ? await db.article.findUnique({ where: { slug }, select: { id: true } })
            : type === "products"
              ? await db.product.findUnique({ where: { slug }, select: { id: true } })
              : await db.tag.findUnique({ where: { slug }, select: { id: true } });
    results.push({
      index,
      key,
      ok: true,
      error: exists ? "already exists — will be skipped" : undefined,
    });
  }
  return results;
}

/* ------------------------------------------------------------------ */
/* Commit                                                              */
/* ------------------------------------------------------------------ */

export type CommitSummary = { created: number; skipped: number; failed: number };

export async function commitImport(
  type: ImportType,
  rows: unknown[],
): Promise<CommitSummary> {
  const summary: CommitSummary = { created: 0, skipped: 0, failed: 0 };

  for (const row of rows) {
    try {
      const parsed = SCHEMAS[type].safeParse(row);
      if (!parsed.success) {
        summary.failed += 1;
        continue;
      }
      const data = parsed.data as Record<string, unknown>;
      const key = keyOf(type, data);

      if (type === "recipes") {
        const d = data as unknown as z.infer<typeof recipeSchema>;
        if (await db.recipe.findUnique({ where: { slug: d.slug }, select: { id: true } })) {
          summary.skipped += 1;
          continue;
        }
        await db.$transaction(
          async (tx) => {
            // is_flour/is_water DERIVE from the registry type (owner rule) —
            // explicit row values still override
            const ingIds = [
              ...new Set(d.variations.flatMap((v) => v.formula.items.map((i) => i.ingredient))),
            ];
            const ingRows = await tx.ingredient.findMany({
              where: { id: { in: ingIds } },
              select: { id: true, type: true },
            });
            const typeOf = new Map(ingRows.map((r) => [r.id, r.type]));

            const recipeRow = await tx.recipe.create({
              data: {
                slug: d.slug,
                verticalId: d.vertical,
                category: d.category ?? null,
                titleFa: d.title_fa,
                titleEn: d.title_en,
                descriptionFa: d.description_fa,
                descriptionEn: d.description_en,
                storyFa: d.story_fa,
                storyEn: d.story_en,
                image: d.image,
                difficulty: d.difficulty,
                prepMin: d.prep_min,
                cookMin: d.cook_min,
                featured: d.featured ?? false,
                published: true,
                statusFa: "published",
                statusEn: "published",
                tagSlugs: d.tags,
                relatedRecipeIds: d.related_recipe_ids,
                relatedArticleIds: d.related_article_ids,
                relatedProductIds: d.related_product_ids,
                tags: { connect: d.tags.map((slug) => ({ slug })) },
              },
              select: { id: true },
            });
            for (const v of d.variations) {
              await tx.recipeVariation.create({
                data: {
                  recipeId: recipeRow.id,
                  slug: v.slug,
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
                  statusFa: "published",
                  statusEn: "published",
                  items: {
                    create: v.formula.items.map((it, i) => ({
                      ingredientId: it.ingredient,
                      bakersPct: it.bakers_pct,
                      isFlour: it.is_flour ?? typeOf.get(it.ingredient) === "flour",
                      isWater: it.is_water ?? typeOf.get(it.ingredient) === "water",
                      order: i,
                    })),
                  },
                },
              });
            }
          },
          TX_OPTS,
        );
        summary.created += 1;
      } else if (type === "articles") {
        const d = data as unknown as z.infer<typeof articleSchema>;
        if (await db.article.findUnique({ where: { slug: d.slug }, select: { id: true } })) {
          summary.skipped += 1;
          continue;
        }
        await db.article.create({
          data: {
            slug: d.slug,
            verticalId: d.vertical,
            titleFa: d.title_fa,
            titleEn: d.title_en,
            excerptFa: d.excerpt_fa,
            excerptEn: d.excerpt_en,
            bodyFa: d.body_fa,
            bodyEn: d.body_en,
            cover: d.cover,
            publishDate: new Date(d.publish_date),
            published: true,
            statusFa: "published",
            statusEn: "published",
            tagSlugs: d.tags,
            relatedRecipeIds: d.related_recipe_ids,
            relatedArticleIds: d.related_article_ids,
            relatedProductIds: d.related_product_ids,
            tags: { connect: d.tags.map((slug) => ({ slug })) },
          },
        });
        summary.created += 1;
      } else if (type === "products") {
        const d = data as unknown as z.infer<typeof productSchema>;
        if (await db.product.findUnique({ where: { slug: d.slug }, select: { id: true } })) {
          summary.skipped += 1;
          continue;
        }
        await db.product.create({
          data: {
            slug: d.slug,
            verticalId: d.vertical ?? null,
            nameFa: d.name_fa,
            nameEn: d.name_en,
            blurbFa: d.blurb_fa,
            blurbEn: d.blurb_en,
            priceFa: d.price_fa ?? null,
            priceEn: d.price_en ?? null,
            image: d.image ?? null,
            category: d.category ?? null,
            inStock: d.in_stock ?? true,
            sku: d.sku ?? null,
            whyChoseFa: d.why_chose_fa ?? null,
            whyChoseEn: d.why_chose_en ?? null,
            published: d.published,
            statusFa: "published",
            statusEn: "published",
            tagSlugs: d.tags,
            relatedRecipeIds: d.related_recipe_ids,
            relatedArticleIds: d.related_article_ids,
            relatedProductIds: d.related_product_ids,
            tags: { connect: d.tags.map((slug) => ({ slug })) },
          },
        });
        // BIDIRECTIONAL SYNC — mirror relatedRecipeIds onto the recipes'
        // relatedProductIds so /recipes/:slug shows «محصولات مرتبط» too
        await mirrorProductRecipeLinks(d.slug, d.related_recipe_ids);
        summary.created += 1;
      } else if (type === "tags") {
        const d = data as unknown as z.infer<typeof tagSchema>;
        if (await db.tag.findUnique({ where: { slug: d.slug }, select: { id: true } })) {
          summary.skipped += 1;
          continue;
        }
        await db.tag.create({
          data: { slug: d.slug, nameFa: d.name_fa, nameEn: d.name_en },
        });
        summary.created += 1;
      } else {
        const d = data as unknown as z.infer<typeof ingredientSchema>;
        if (await db.ingredient.findUnique({ where: { id: d.id }, select: { id: true } })) {
          summary.skipped += 1;
          continue;
        }
        await db.ingredient.create({
          data: {
            id: d.id,
            nameFa: d.name_fa,
            nameEn: d.name_en,
            type: d.type,
            waterFactor: d.water_factor ?? 1.0,
            unit: d.unit ?? null,
          },
        });
        summary.created += 1;
      }
    } catch (error) {
      console.error("[import/commit]", type, error);
      summary.failed += 1;
    }
  }

  if (summary.created > 0) {
    revalidateContent(); // listings + sitemap pick up the imports
  }
  return summary;
}
