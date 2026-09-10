import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAdminRecipeByRef } from "@/lib/repositories/recipes";
import { getRegistries } from "@/lib/repositories/recipes";
import { listAuthors } from "@/lib/repositories/users";
import { RecipeEditClient } from "./edit-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Edit recipe",
  robots: { index: false, follow: false },
};

/**
 * /admin/recipes/[id]/edit (B3) — SIMPLE recipe-family editor. The [id]
 * param name is forced by the pre-existing R4b editor route; the VALUE is
 * the recipe slug. View access = any panel role via the (panel) layout;
 * the PUT API independently re-checks the live panel role.
 *
 * Story arrays are flattened to plain text for the textareas (blank line =
 * new paragraph). Unknown slug → redirect to /admin/content.
 */
export default async function RecipeEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: slug } = await params;
  const recipe = await getAdminRecipeByRef(slug);
  if (!recipe) redirect("/admin/content");

  const registries = await getRegistries();
  const authors = await listAuthors();

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">
          Edit recipe
        </h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          slug: {recipe.slug} · simple editor (B3) · save revalidates the
          public site
        </p>
      </div>
      <RecipeEditClient
        recipe={{
          id: recipe.id,
          slug: recipe.slug,
          titleFa: recipe.titleFa,
          titleEn: recipe.titleEn,
          descriptionFa: recipe.descriptionFa,
          descriptionEn: recipe.descriptionEn,
          storyFaText: recipe.storyFa.join("\n\n"),
          storyEnText: recipe.storyEn.join("\n\n"),
          image: recipe.image,
          difficulty: recipe.difficulty,
          prepMin: recipe.prepMin,
          cookMin: recipe.cookMin,
          // PHASE 1.2 — repeater fields ship as raw JSON strings; the client
          // parses defensively (null/empty → empty repeater).
          servings: recipe.servings,
          nutritionJson:
            recipe.nutritionJson == null ? null : JSON.stringify(recipe.nutritionJson),
          equipmentJson:
            recipe.equipmentJson == null ? null : JSON.stringify(recipe.equipmentJson),
          tipsJson: recipe.tipsJson == null ? null : JSON.stringify(recipe.tipsJson),
          // T1 — rich content (Json columns ship as raw strings)
          restMin: recipe.restMin,
          videoUrl: recipe.videoUrl,
          faqJson: recipe.faqJson == null ? null : JSON.stringify(recipe.faqJson),
          scheduleJson:
            recipe.scheduleJson == null ? null : JSON.stringify(recipe.scheduleJson),
          careJson: recipe.careJson == null ? null : JSON.stringify(recipe.careJson),
          safetyFa: recipe.safetyFa,
          safetyEn: recipe.safetyEn,
          whyWorksFa: recipe.whyWorksFa,
          whyWorksEn: recipe.whyWorksEn,
          featured: recipe.featured,
          published: recipe.published,
          isPro: recipe.isPro,
          authorId: recipe.authorId,
          verticalId: recipe.verticalId,
          category: recipe.category,
          tagSlugs: recipe.tagSlugs,
          metaTitleFa: recipe.metaTitleFa,
          metaTitleEn: recipe.metaTitleEn,
          metaDescriptionFa: recipe.metaDescriptionFa,
          metaDescriptionEn: recipe.metaDescriptionEn,
          variations: recipe.variations.map((v) => ({
            id: v.id,
            slug: v.slug,
            nameFa: v.nameFa,
            nameEn: v.nameEn,
            published: v.published,
            isPro: v.isPro,
            formulaCount: v.formula.length,
            // PHASE 2 — rows for the client-side nutrition calculator
            // (amount = the row's quantity in its unit; legacy bakers-% rows
            // carry unit "g" so ×1 keeps values sensible for kcal math)
            formula: v.formula.map((f) => ({
              ingredientId: f.ingredientId,
              amount: f.bakersPct,
              unit: f.unit,
            })),
          })),
        }}
        authors={authors}
        verticals={registries.verticals}
        tags={registries.tags}
        // PHASE 2 — ingredients with per-100g nutrition feed the calculator
        ingredients={registries.ingredients}
      />
    </div>
  );
}
