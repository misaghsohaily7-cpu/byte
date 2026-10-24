"use client";

import { RecipeCard } from "@/components/retro/recipe-card";
import type { RecipeFamily } from "@/data/client";
import type { RecipeFamilyCalorieSummary } from "@/lib/recipe-nutrition";

/**
 * CREATOR RECIPES (I3) — the published-recipes grid. Presentational: the
 * screen hands it the already filtered/sorted/paged list + the SSR calorie
 * index. 1 column (mobile) → 2 (tablet) → 3 (desktop).
 */
export function CreatorRecipes({
  recipes,
  nutritionIndex,
}: {
  recipes: RecipeFamily[];
  nutritionIndex: Record<string, RecipeFamilyCalorieSummary>;
}) {
  if (recipes.length === 0) {
    return (
      <div className="border-2 border-dashed border-line bg-surface p-10 text-center shadow-hard">
        <p dir="ltr" className="font-mono text-sm text-ink-soft">
          No recipes published yet — check back soon.
        </p>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {recipes.map((recipe) => (
        <RecipeCard key={recipe.slug} recipe={recipe} nutrition={nutritionIndex[recipe.slug]} />
      ))}
    </div>
  );
}
