/**
 * ONE-TIME BACKFILL (R5a item 2) — mirror product.relatedRecipeIds into
 * recipe.relatedProductIds for the rows imported before the bidirectional
 * sync existed (the seed import wrote the relation one-way).
 *
 * Idempotent: recipes already carrying the product slug are left alone;
 * stale slugs (product renamed/deleted) are scrubbed. Safe to re-run.
 *
 * Run: bun prisma/backfill-product-recipe-mirror.ts
 */
import { PrismaClient } from "@prisma/client";

/* Same env discipline as backup-pg.ts: the sandbox shell may carry a
   non-postgres DATABASE_URL — prefer DIRECT_URL and refuse to run otherwise. */
const url = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
if (!url.startsWith("postgresql")) {
  console.error("FATAL: DATABASE_URL/DIRECT_URL is not postgresql — refusing to run.");
  process.exit(1);
}
const db = new PrismaClient({
  datasources: { db: { url } },
  log: ["error"],
});

async function main() {
  const products = await db.product.findMany({
    select: { slug: true, relatedRecipeIds: true },
  });
  const recipes = await db.recipe.findMany({
    select: { id: true, slug: true, relatedProductIds: true },
  });

  const productSlugs = new Set(products.map((p) => p.slug));
  /** product slug → recipe slugs it claims (from the forward side) */
  const forward = new Map<string, Set<string>>();
  for (const p of products) {
    forward.set(p.slug, new Set((p.relatedRecipeIds as string[] | null) ?? []));
  }

  let added = 0;
  let scrubbed = 0;

  for (const recipe of recipes) {
    const has = (recipe.relatedProductIds as string[] | null) ?? [];
    const next = new Set(has);

    // forward mirror: product claims this recipe → recipe points back
    for (const [productSlug, recipeSlugs] of forward) {
      if (recipeSlugs.has(recipe.slug) && !next.has(productSlug)) {
        next.add(productSlug);
        added += 1;
      }
    }
    // scrub backlinks whose product no longer exists
    for (const slug of [...next]) {
      if (!productSlugs.has(slug)) {
        next.delete(slug);
        scrubbed += 1;
      }
    }

    const nextList = recipes.length ? [...next] : [];
    const changed =
      nextList.length !== has.length || nextList.some((s) => !has.includes(s));
    if (changed) {
      await db.recipe.update({
        where: { id: recipe.id },
        data: { relatedProductIds: nextList },
      });
      console.log(`recipe ${recipe.slug}: [${has.join(",") || "∅"}] → [${nextList.join(",") || "∅"}]`);
    }
  }

  console.log(
    `\nbackfill done — ${products.length} products · ${recipes.length} recipes · +${added} mirrored · -${scrubbed} scrubbed`,
  );
}

main()
  .catch((error) => {
    console.error("backfill failed:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
