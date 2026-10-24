import { z } from "zod";

export const ProductionIngredientSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(120),
  grams: z.number().finite().positive().max(10_000_000),
  pricePerKgToman: z.number().finite().min(0).max(1_000_000_000).nullable(),
}).strict();

export const ProductionScenarioSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(80),
  outputCount: z.number().int().min(1).max(100_000),
  ingredients: z.array(ProductionIngredientSchema).min(1).max(40),
}).strict();

export const ProductionProjectSchema = z.object({
  title: z.string().trim().min(1).max(120),
  scenarios: z.array(ProductionScenarioSchema).min(1).max(3),
}).strict();

export type ProductionIngredient = z.infer<typeof ProductionIngredientSchema>;
export type ProductionScenario = z.infer<typeof ProductionScenarioSchema>;
export type ProductionProjectInput = z.infer<typeof ProductionProjectSchema>;

export function summarizeProductionScenario(scenario: ProductionScenario) {
  let knownCostToman = 0;
  const missingPrices: string[] = [];

  for (const ingredient of scenario.ingredients) {
    if (ingredient.pricePerKgToman === null) {
      missingPrices.push(ingredient.name);
    } else {
      knownCostToman += (ingredient.grams / 1000) * ingredient.pricePerKgToman;
    }
  }

  const isComplete = missingPrices.length === 0;
  return {
    knownCostToman,
    isComplete,
    missingPrices,
    costPerOutputToman: isComplete ? knownCostToman / scenario.outputCount : null,
  };
}
