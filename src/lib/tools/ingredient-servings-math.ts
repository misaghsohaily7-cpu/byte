export interface IngredientServingRow {
  id: string;
  name: string;
  amount: number;
  unit: string;
}

export interface IngredientServingsInput {
  baseServings: number;
  targetServings: number;
  ingredients: IngredientServingRow[];
}

export interface IngredientServingsResult extends IngredientServingsInput {
  scale: number;
  rows: Array<IngredientServingRow & { perServing: number; targetAmount: number }>;
}

/** Proportionally scale quantities while preserving the entered units. */
export function calculateIngredientServings(input: IngredientServingsInput): IngredientServingsResult | null {
  const { baseServings, targetServings } = input;
  if (!Number.isInteger(baseServings) || baseServings < 1 || baseServings > 10_000) return null;
  if (!Number.isInteger(targetServings) || targetServings < 1 || targetServings > 10_000) return null;

  const rows = input.ingredients.filter((row) => row.name.trim() || Number.isFinite(row.amount));
  if (rows.length === 0 || rows.some((row) =>
    !row.name.trim() || !Number.isFinite(row.amount) || row.amount < 0 || row.amount > 10_000_000 || !row.unit.trim()
  )) return null;

  const scale = targetServings / baseServings;
  return {
    ...input,
    scale,
    rows: rows.map((row) => ({
      ...row,
      perServing: Math.round((row.amount / baseServings) * 100) / 100,
      targetAmount: Math.round((row.amount * scale) * 100) / 100,
    })),
  };
}
