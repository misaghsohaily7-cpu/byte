import { convertQuantity, type IngredientMeasureFacts, type QuantityConversion, type UnitKey } from "@/lib/units";

export interface IngredientUnitOption {
  id: string;
  nameFa: string;
  nameEn: string;
  densityGperMl: number | null;
  cupWeightG: number | null;
  pieceWeightG: number | null;
}

export function convertIngredientUnit(input: {
  amount: number;
  from: UnitKey;
  to: UnitKey;
  facts?: IngredientMeasureFacts;
}): QuantityConversion | null {
  if (!Number.isFinite(input.amount) || input.amount < 0 || input.amount > 1_000_000) return null;
  return convertQuantity(input.amount, input.from, input.to, input.facts ?? {});
}
