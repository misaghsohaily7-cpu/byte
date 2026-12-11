import { v1Error, v1Ok } from "@/lib/api/v1";
import { logError } from "@/lib/logger";
import { resolveViewer } from "@/lib/membership";
import { getRecipeCookCount } from "@/lib/repositories/cook-log";
import { getRecipeFamilyNutrition } from "@/lib/repositories/nutrition";
import { getRecipeRatingSummary } from "@/lib/repositories/recipe-ratings";
import { getSiteRecipeBundle } from "@/lib/site-content";

export const dynamic = "force-dynamic";

/** GET /api/v1/recipes/[slug] — access-resolved recipe family, variations, ingredients, nutrition & public social aggregates. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;

  try {
    const [viewer, bundle, nutrition, cookCount, rating] = await Promise.all([
      resolveViewer(),
      getSiteRecipeBundle(slug),
      getRecipeFamilyNutrition(slug),
      getRecipeCookCount(slug),
      getRecipeRatingSummary(slug),
    ]);

    if (!bundle) {
      return v1Error("not_found", 404);
    }

    const isAnonymousPublic = viewer.userId === null && viewer.accessLevel === "public";
    return v1Ok(
      {
        recipe: bundle.recipe,
        ingredients: bundle.ingredients,
        vertical: bundle.vertical,
        nutrition: nutrition ?? null,
        social: {
          cookCount,
          rating: {
            average: rating.average,
            count: rating.count,
          },
        },
      },
      { cache: isAnonymousPublic ? "public" : "private" },
    );
  } catch (error) {
    logError("[api/v1/recipes/[slug] GET]", error);
    return v1Error("server_error", 500);
  }
}
