import type { Formula, Ingredient } from "@/data/types";
import { convertQuantity } from "@/lib/units";

/** Return a total only when every row can be converted without assumptions. */
export function formulaWeightGrams(
  formula: Formula,
  getIngredient: (id: string) => Ingredient | undefined,
): number | null {
  let total = 0;
  for (const item of formula.items) {
    const ingredient = getIngredient(item.ingredient);
    const converted = convertQuantity(item.bakers_pct, item.unit ?? "g", "g", {
      densityGperMl: ingredient?.density_g_per_ml,
      cupWeightG: ingredient?.cup_weight_g,
      pieceWeightG: ingredient?.piece_weight_g,
    });
    if (!converted) return null;
    total += converted.amount;
  }
  return total;
}
