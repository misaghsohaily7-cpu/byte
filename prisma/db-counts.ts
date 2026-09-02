/**
 * BYTE row-count probe — works against whatever @prisma/client currently
 * targets (SQLite pre-flip, Postgres post-flip). Content tables print
 * "n/a" while the datasource cannot serve them.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({ log: [] });

async function safe(name: string, fn: () => Promise<number>) {
  try {
    console.log(`${name.padEnd(16)} ${await fn()}`);
  } catch {
    console.log(`${name.padEnd(16)} n/a (table absent on this datasource)`);
  }
}

await safe("User", () => db.user.count());
await safe("Favorite", () => db.favorite.count());
await safe("SavedFormula", () => db.savedFormula.count());
await safe("Comment", () => db.comment.count());
await safe("Vertical", () => db.vertical.count());
await safe("Ingredient", () => db.ingredient.count());
await safe("Tag", () => db.tag.count());
await safe("Recipe", () => db.recipe.count());
await safe("RecipeVariation", () => db.recipeVariation.count());
await safe("FormulaItem", () => db.formulaItem.count());
await safe("Article", () => db.article.count());
await safe("Product", () => db.product.count());
await safe("ProductVariant", () => db.productVariant.count());
await safe("Category", () => db.category.count());
await safe("MembershipPlan", () => db.membershipPlan.count());
await safe("Subscription", () => db.subscription.count());
await safe("Payment", () => db.payment.count());

await db.$disconnect();
