import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirst, findMany, ingredientFacts, resolveViewer, getNutritionPolicy } = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  ingredientFacts: vi.fn(),
  resolveViewer: vi.fn(),
  getNutritionPolicy: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  db: {
    recipe: { findFirst, findMany },
    ingredient: { findMany: ingredientFacts },
  },
}));
vi.mock("@/lib/membership", () => ({ resolveViewer }));
vi.mock("@/lib/nutrition-policy", async () => {
  const actual = await vi.importActual<typeof import("@/lib/nutrition-policy-shared")>("@/lib/nutrition-policy-shared");
  return { ...actual, getNutritionPolicy };
});
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

import { bumpMemoryCacheVersion } from "@/lib/memory-cache";
import {
  getRecipeCalorieGate,
  getRecipeFamilyNutrition,
  getRecipeNutritionIndex,
  getRecipePreviewNutrition,
} from "./nutrition";

const variation = (slug: string, servings: number | null, amount = 100) => ({
  slug,
  servings,
  measureMode: "standard",
  targetPieces: 1,
  targetWeightPerPieceG: 100,
  items: [{ ingredientId: "lentils", bakersPct: amount, unit: "g" }],
});

const family = (over: Partial<{ slug: string; verticalId: string; secondaryVerticals: { id: string }[] }> = {}) => ({
  slug: over.slug ?? "salad",
  verticalId: over.verticalId ?? "health",
  secondaryVerticals: over.secondaryVerticals ?? [],
  servings: 4,
  _count: { variations: 2 },
  variations: [variation("classic", 2), variation("large", 1, 150)],
});

beforeEach(() => {
  vi.resetAllMocks();
  bumpMemoryCacheVersion();
  resolveViewer.mockResolvedValue({ accessLevel: "pro" });
  getNutritionPolicy.mockResolvedValue({ defaultHealthAccess: "pro", recipeOverrides: {} });
  ingredientFacts.mockResolvedValue([
    {
      id: "lentils",
      nameFa: "عدس",
      nameEn: "Lentils",
      caloriesPer100g: 200,
      proteinPer100g: 10,
      carbsPer100g: 20,
      fatPer100g: 1,
      fiberPer100g: 5,
      densityGperMl: null,
    },
  ]);
});

describe("family nutrition repository", () => {
  it("uses all published accessible variations and each variation's serving count for Health recipes", async () => {
    resolveViewer.mockResolvedValue({ accessLevel: "public" });
    getNutritionPolicy.mockResolvedValue({ defaultHealthAccess: "free", recipeOverrides: {} });
    findFirst.mockResolvedValue(family());
    const result = await getRecipeFamilyNutrition("salad");
    expect(result?.summary).toEqual({
      minPerServingKcal: 100,
      maxPerServingKcal: 300,
      partial: false,
      coverage: { covered: 2, total: 2 },
    });
    const query = findFirst.mock.calls[0][0];
    expect(query.where).toMatchObject({ published: true, approvalStatus: "approved", accessLevel: { in: ["public"] } });
    expect(query.select.variations.where).toEqual({ published: true, accessLevel: { in: ["public"] } });
    expect(query.select.variations).not.toHaveProperty("take");
    expect(ingredientFacts).toHaveBeenCalledTimes(1);
    expect(ingredientFacts.mock.calls[0][0].where.id.in).toEqual(["lentils"]);
  });

  it("discloses omitted locked variations without serializing their nutrition", async () => {
    resolveViewer.mockResolvedValue({ accessLevel: "public" });
    getNutritionPolicy.mockResolvedValue({ defaultHealthAccess: "free", recipeOverrides: {} });
    findFirst.mockResolvedValue({
      ...family(),
      _count: { variations: 3 },
      variations: [variation("classic", 2)],
    });
    const result = await getRecipeFamilyNutrition("salad");
    expect(result?.summary).toMatchObject({ partial: true, coverage: { covered: 1, total: 3 } });
    expect(Object.keys(result!.variations)).toEqual(["classic"]);
    expect(findFirst.mock.calls[0][0].select.variations.where.accessLevel.in).not.toContain("club");
  });

  it("excludes non-health recipes even for pro viewers", async () => {
    findFirst.mockResolvedValue(family({ slug: "sourdough", verticalId: "bakery" }));
    expect(await getRecipeFamilyNutrition("sourdough")).toBeNull();
    expect(ingredientFacts).not.toHaveBeenCalled();
    expect(await getRecipeCalorieGate("sourdough")).toBe("hidden");
  });

  it("gates default Health recipes to pro viewers unless overridden as free", async () => {
    resolveViewer.mockResolvedValue({ accessLevel: "club" });
    getNutritionPolicy.mockResolvedValue({
      defaultHealthAccess: "pro",
      recipeOverrides: { "free-salad": "free" },
    });

    findFirst.mockResolvedValue(family({ slug: "pro-salad" }));
    expect(await getRecipeFamilyNutrition("pro-salad")).toBeNull();
    expect(await getRecipeCalorieGate("pro-salad")).toBe("locked-pro");
    expect(ingredientFacts).not.toHaveBeenCalled();

    findFirst.mockResolvedValue(family({ slug: "free-salad" }));
    const freeRes = await getRecipeFamilyNutrition("free-salad");
    expect(freeRes?.summary.minPerServingKcal).toBe(100);
    expect(await getRecipeCalorieGate("free-salad")).toBe("visible");
  });

  it("builds family card ranges only for visible Health recipes with one batched ingredient read", async () => {
    resolveViewer.mockResolvedValue({ accessLevel: "public" });
    getNutritionPolicy.mockResolvedValue({
      defaultHealthAccess: "pro",
      recipeOverrides: { salad: "free" },
    });
    findMany.mockResolvedValue([family({ slug: "salad" }), family({ slug: "pro-only" })]);
    const result = await getRecipeNutritionIndex();
    expect(result.salad).toEqual({
      minPerServingKcal: 100,
      maxPerServingKcal: 300,
      partial: false,
      coverage: { covered: 2, total: 2 },
    });
    expect(result["pro-only"]).toBeUndefined();
    expect(result.salad).not.toHaveProperty("kcal");
    expect(ingredientFacts).toHaveBeenCalledTimes(1);
    expect(findMany.mock.calls[0][0].select.variations).not.toHaveProperty("take");
  });

  it("previews the same family range for Health draft variations and returns null for non-health", async () => {
    findFirst.mockResolvedValue(family());
    const result = await getRecipePreviewNutrition("salad");
    expect(result?.summary.maxPerServingKcal).toBe(300);
    expect(findFirst.mock.calls[0][0].select.variations.where).toEqual({});

    findFirst.mockResolvedValue(family({ verticalId: "cooking" }));
    expect(await getRecipePreviewNutrition("stew")).toBeNull();
  });

  it("does not read facts when the family is absent or inaccessible", async () => {
    findFirst.mockResolvedValue(null);
    expect(await getRecipeFamilyNutrition("missing")).toBeNull();
    expect(ingredientFacts).not.toHaveBeenCalled();
  });
});
