import { z } from "zod";
import type { ContentAccessLevel } from "@/data/types";

export const NUTRITION_POLICY_KEY = "nutrition_access_policy_v1";

export const HEALTH_CALORIE_OVERRIDES = ["free", "pro", "hidden"] as const;
export type HealthCalorieOverride = (typeof HEALTH_CALORIE_OVERRIDES)[number];
export type HealthCalorieSetting = "default" | HealthCalorieOverride;
export type RecipeCalorieGate = "visible" | "locked-pro" | "hidden";

export const nutritionPolicySchema = z.object({
  defaultHealthAccess: z.enum(["pro", "free"]).default("pro"),
  recipeOverrides: z
    .record(z.string().min(1).max(120), z.enum(HEALTH_CALORIE_OVERRIDES))
    .default({}),
});

export type NutritionPolicy = z.infer<typeof nutritionPolicySchema>;

export const DEFAULT_NUTRITION_POLICY: NutritionPolicy = {
  defaultHealthAccess: "pro",
  recipeOverrides: {},
};

export function parseNutritionPolicy(raw: unknown): NutritionPolicy {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return DEFAULT_NUTRITION_POLICY;
    }
  }
  const parsed = nutritionPolicySchema.safeParse(candidate);
  return parsed.success ? parsed.data : DEFAULT_NUTRITION_POLICY;
}

export function isHealthRecipe(
  verticalId: string | null | undefined,
  secondaryVerticalIds?: readonly string[] | null,
): boolean {
  return verticalId === "health" || Boolean(secondaryVerticalIds?.includes("health"));
}

export function resolveCalorieGate({
  slug,
  verticalId,
  secondaryVerticalIds,
  viewerAccessLevel,
  policy,
}: {
  slug: string;
  verticalId: string | null | undefined;
  secondaryVerticalIds?: readonly string[] | null;
  viewerAccessLevel: ContentAccessLevel;
  policy: NutritionPolicy;
}): RecipeCalorieGate {
  if (!isHealthRecipe(verticalId, secondaryVerticalIds)) {
    return "hidden";
  }
  const override = policy.recipeOverrides[slug];
  if (override === "hidden") {
    return "hidden";
  }
  const effectiveMode = override ?? policy.defaultHealthAccess;
  if (effectiveMode === "free") {
    return "visible";
  }
  return viewerAccessLevel === "pro" ? "visible" : "locked-pro";
}

export function getRecipeCalorieSetting(
  slug: string,
  policy: NutritionPolicy,
): HealthCalorieSetting {
  return policy.recipeOverrides[slug] ?? "default";
}
