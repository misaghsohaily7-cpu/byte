import { cache } from "react";
import { db } from "@/lib/db";
import { bumpMemoryCacheVersion, withMemoryCache } from "@/lib/memory-cache";
import {
  DEFAULT_NUTRITION_POLICY,
  NUTRITION_POLICY_KEY,
  nutritionPolicySchema,
  parseNutritionPolicy,
  type HealthCalorieSetting,
  type NutritionPolicy,
} from "./nutrition-policy-shared";

export * from "./nutrition-policy-shared";

async function readNutritionPolicyFromDb(): Promise<NutritionPolicy> {
  try {
    const row = await db.setting.findUnique({
      where: { key: NUTRITION_POLICY_KEY },
      select: { value: true },
    });
    if (!row?.value) return DEFAULT_NUTRITION_POLICY;
    return parseNutritionPolicy(row.value);
  } catch {
    return DEFAULT_NUTRITION_POLICY;
  }
}

export const getNutritionPolicy = cache(async (): Promise<NutritionPolicy> => {
  return withMemoryCache("nutrition:policy:v1", 60_000, readNutritionPolicyFromDb);
});

export async function saveNutritionPolicy(input: NutritionPolicy): Promise<NutritionPolicy> {
  const normalized = nutritionPolicySchema.parse(input);
  await db.setting.upsert({
    where: { key: NUTRITION_POLICY_KEY },
    create: { key: NUTRITION_POLICY_KEY, value: JSON.stringify(normalized) },
    update: { value: JSON.stringify(normalized) },
  });
  bumpMemoryCacheVersion();
  return normalized;
}

export async function setRecipeCalorieOverride(
  slug: string,
  setting: HealthCalorieSetting,
): Promise<NutritionPolicy> {
  const current = await readNutritionPolicyFromDb();
  const nextOverrides = { ...current.recipeOverrides };
  if (setting === "default") {
    delete nextOverrides[slug];
  } else {
    nextOverrides[slug] = setting;
  }
  return saveNutritionPolicy({
    defaultHealthAccess: current.defaultHealthAccess,
    recipeOverrides: nextOverrides,
  });
}
