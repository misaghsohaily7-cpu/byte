/**
 * READ-ONLY CONTENT INVENTORY (R5a item 3 pre-flight).
 * Lists every recipe/article/product row with identity + relation arrays
 * so deletions can be targeted precisely and ghost references spotted
 * BEFORE they happen. Prints Comment/Favorite/SavedFormula totals for
 * orphan-risk assessment.
 *
 * Run: bun prisma/content-inventory.ts
 * Same env discipline as backup-pg.ts: prefer DIRECT_URL, refuse non-pg.
 */
import { PrismaClient } from "@prisma/client";

const url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
if (!url.startsWith("postgresql")) {
  console.error("FATAL: DATABASE_URL/DIRECT_URL is not postgresql — refusing to run.");
  process.exit(1);
}
const db = new PrismaClient({ datasources: { db: { url } }, log: ["error"] });

const j = (v: unknown) => JSON.stringify(v ?? []);

async function main() {
  const [recipes, articles, products, comments, favorites, formulas] = await Promise.all([
    db.recipe.findMany({
      select: {
        id: true, slug: true, titleFa: true, published: true,
        relatedRecipeIds: true, relatedArticleIds: true, relatedProductIds: true, tagSlugs: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    db.article.findMany({
      select: {
        id: true, slug: true, titleFa: true, published: true,
        relatedRecipeIds: true, tagSlugs: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    db.product.findMany({
      select: {
        id: true, slug: true, nameFa: true, published: true,
        relatedRecipeIds: true, tagSlugs: true,
      },
      orderBy: { createdAt: "asc" },
    }),
    db.comment.count(),
    db.favorite.count(),
    db.savedFormula.count(),
  ]);

  console.log("=== RECIPES ===");
  for (const r of recipes) {
    console.log(
      `id=${r.id} | slug=${r.slug} | pub=${r.published} | title="${r.titleFa}"\n` +
      `    relRecipes=${j(r.relatedRecipeIds)} relArticles=${j(r.relatedArticleIds)} relProducts=${j(r.relatedProductIds)} tags=${j(r.tagSlugs)}`,
    );
  }
  console.log("=== ARTICLES ===");
  for (const a of articles) {
    console.log(
      `id=${a.id} | slug=${a.slug} | pub=${a.published} | title="${a.titleFa}"\n` +
      `    relRecipes=${j(a.relatedRecipeIds)} tags=${j(a.tagSlugs)}`,
    );
  }
  console.log("=== PRODUCTS ===");
  for (const p of products) {
    console.log(
      `id=${p.id} | slug=${p.slug} | pub=${p.published} | name="${p.nameFa}"\n` +
      `    relRecipes=${j(p.relatedRecipeIds)} tags=${j(p.tagSlugs)}`,
    );
  }
  console.log("=== LOOSE-REF TOTALS ===");
  console.log(`comments=${comments} favorites=${favorites} savedFormulas=${formulas}`);
  console.log("=== COUNTS ===");
  console.log(`recipes=${recipes.length} articles=${articles.length} products=${products.length}`);
}

await main().finally(() => db.$disconnect());
