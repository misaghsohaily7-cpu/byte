import { v1Error, v1Ok } from "@/lib/api/v1";
import {
  availableGuidedModes,
  defaultGuidedMode,
  isGuidedContentLocked,
  isGuidedMode,
  modeStageLabel,
  stepDurationSeconds,
} from "@/lib/cook/guided-mode";
import { logError } from "@/lib/logger";
import { resolveViewer } from "@/lib/membership";
import { getSiteRecipeBundle } from "@/lib/site-content";

export const dynamic = "force-dynamic";

/** GET /api/v1/recipes/[slug]/cook — structured guided-mode payload for web & mobile clients. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const { searchParams } = new URL(request.url);
  const requestedVariationSlug = searchParams.get("variation")?.trim() || null;
  const requestedModeParam = searchParams.get("mode")?.trim() || null;

  try {
    const [viewer, bundle] = await Promise.all([
      resolveViewer(),
      getSiteRecipeBundle(slug),
    ]);

    if (!bundle || bundle.recipe.variations.length === 0) {
      return v1Error("not_found", 404);
    }

    const { recipe, ingredients } = bundle;
    const variation = requestedVariationSlug
      ? recipe.variations.find((item) => item.slug === requestedVariationSlug)
      : recipe.variations[0];

    if (!variation) {
      return v1Error("not_found", 404);
    }

    if (isGuidedContentLocked(recipe, variation)) {
      return v1Error("subscription_required", 403, {
        requiredAccessLevel: variation.access_level ?? recipe.access_level ?? "club",
      });
    }

    const defaultMode = defaultGuidedMode(recipe.vertical);
    const availableModes = availableGuidedModes(recipe, variation);
    const activeMode =
      requestedModeParam &&
      isGuidedMode(requestedModeParam) &&
      availableModes.includes(requestedModeParam)
        ? requestedModeParam
        : defaultMode;

    const usedIngredientIds = new Set(variation.formula.items.map((item) => item.ingredient));
    const usedIngredients = ingredients.filter((item) => usedIngredientIds.has(item.id));
    const mappedSteps = variation.steps
      .filter((step) => !step.locked)
      .map((step, index) => ({
        index,
        ...step,
        duration_seconds: stepDurationSeconds(step) ?? null,
        stage_fa: modeStageLabel(activeMode, step.mode_stage, true),
        stage_en: modeStageLabel(activeMode, step.mode_stage, false),
      }));

    const isAnonymousPublic = viewer.userId === null && viewer.accessLevel === "public";
    return v1Ok(
      {
        recipe: {
          slug: recipe.slug,
          title_fa: recipe.title_fa,
          title_en: recipe.title_en,
          vertical: recipe.vertical,
          servings: recipe.servings ?? 4,
          prep_min: recipe.prep_min,
          cook_min: recipe.cook_min,
          rest_min: recipe.rest_min ?? null,
          image: recipe.image,
        },
        variation: {
          ...variation,
          steps: mappedSteps,
        },
        ingredients: usedIngredients,
        defaultMode,
        activeMode,
        availableModes,
      },
      { cache: isAnonymousPublic ? "public" : "private" },
    );
  } catch (error) {
    logError("[api/v1/recipes/[slug]/cook GET]", error);
    return v1Error("server_error", 500);
  }
}
