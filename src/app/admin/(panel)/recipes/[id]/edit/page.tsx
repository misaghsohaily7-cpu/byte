import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import {
  getAdminRecipeByRef,
  getRegistries,
} from "@/lib/repositories/recipes";
import { listAuthors } from "@/lib/repositories/users";
import { getNutritionPolicy, getRecipeCalorieSetting } from "@/lib/nutrition-policy";
import { getPanelViewer } from "@/lib/panel-viewer";
import { RecipeEditShell } from "./recipe-edit-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Edit recipe",
  robots: { index: false, follow: false },
};

/**
 * /admin/recipes/[id]/edit — U, the UNIFIED recipe editor. The [id] param
 * name is forced by the pre-existing sibling /admin/recipes/[id] route
 * (Next.js forbids two different dynamic names at the same level); the
 * VALUE is the recipe slug (cuid ids resolve too). ONE shell, ONE tab
 * system (?tab=…), publish ONLY in the shell header. The old
 * "simple editor (B3)" page header is gone — the shell renders it.
 *
 * Story arrays are flattened to plain text for the textareas (blank line =
 * new paragraph). Unknown ref → redirect to /admin/content.
 */
export default async function RecipeEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: ref } = await params;
  const viewer = await getPanelViewer();
  if (!viewer) redirect("/admin/login");
  /* Rail F3 — the three independent server reads batch into ONE round:
     recipe exists check still short-circuits the redirect before render. */
  const [recipe, registries, authors, nutritionPolicy] = await Promise.all([
    getAdminRecipeByRef(ref),
    getRegistries(viewer.recipeOnly ? { authorId: viewer.userId } : undefined),
    !viewer.recipeOnly ? listAuthors() : Promise.resolve([]),
    getNutritionPolicy(),
  ]);
  if (!recipe) redirect("/admin/content");

  /* Editors and creators may ONLY open their OWN recipe (404 otherwise). */
  const authorScoped = viewer.recipeOnly;
  if (authorScoped && recipe.authorId !== viewer.userId) notFound();

  return (
    <RecipeEditShell
      full={recipe}
      canPublish={!authorScoped}
      family={{
        id: recipe.id,
        secondaryVerticalIds: recipe.secondaryVerticalIds,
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
        showFormulaCalculator: recipe.showFormulaCalculator,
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
        // R1/P3 — vertical builder columns (raw JSON strings)
        troubleshootingJson:
          recipe.troubleshootingJson == null ? null : JSON.stringify(recipe.troubleshootingJson),
        tempGuideJson:
          recipe.tempGuideJson == null ? null : JSON.stringify(recipe.tempGuideJson),
        substitutionsJson:
          recipe.substitutionsJson == null ? null : JSON.stringify(recipe.substitutionsJson),
        brewParamsJson:
          recipe.brewParamsJson == null ? null : JSON.stringify(recipe.brewParamsJson),
        serveParamsJson:
          recipe.serveParamsJson == null ? null : JSON.stringify(recipe.serveParamsJson),
        safetyFa: recipe.safetyFa,
        safetyEn: recipe.safetyEn,
        whyWorksFa: recipe.whyWorksFa,
        whyWorksEn: recipe.whyWorksEn,
        featured: recipe.featured,
        published: recipe.published,
        isPro: recipe.isPro,
        accessLevel: recipe.accessLevel ?? (recipe.isPro ? "club" : "public"),
        calorieAccess: getRecipeCalorieSetting(recipe.slug, nutritionPolicy),
        defaultHealthCalorieAccess: nutritionPolicy.defaultHealthAccess,
        authorId: recipe.authorId,
        verticalId: recipe.verticalId,
        category: recipe.category,
        tagSlugs: recipe.tagSlugs,
        relatedToolIds: recipe.relatedToolIds,
        metaTitleFa: recipe.metaTitleFa,
        metaTitleEn: recipe.metaTitleEn,
        metaDescriptionFa: recipe.metaDescriptionFa,
        metaDescriptionEn: recipe.metaDescriptionEn,
        variations: recipe.variations.map((v) => ({
          servings: v.servings,
          measureMode: v.measureMode,
          targetPieces: v.targetPieces,
          targetWeightPerPieceG: v.targetWeightPerPieceG,
          id: v.id,
          slug: v.slug,
          nameFa: v.nameFa,
          nameEn: v.nameEn,
          published: v.published,
          isPro: v.isPro,
          accessLevel: v.accessLevel,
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
      // Rail F3 — the same bundle feeds the builder island (no refetch)
      registries={registries}
    />
  );
}
