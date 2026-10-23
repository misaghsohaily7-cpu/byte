import type { Difficulty, RecipeFamily } from "@/data/types";
import { toPersianDigits } from "@/lib/design/numbers";

const DIFFICULTY_ORDER: readonly Difficulty[] = ["easy", "medium", "advanced", "professional"];

function nonNegative(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : 0;
}

/**
 * Average estimated total duration for a recipe family. Family-level active
 * and rest time is shared by its variations; each variation contributes its
 * own fermentation duration. Invalid variation durations are ignored.
 */
export function averageRecipeDurationMinutes(recipe: RecipeFamily): number {
  const sharedMinutes =
    nonNegative(recipe.prep_min) +
    nonNegative(recipe.cook_min) +
    nonNegative(recipe.rest_min);
  const durations = recipe.variations
    .map((variation) => variation.fermentation?.time_h)
    .filter((hours): hours is number => typeof hours === "number" && Number.isFinite(hours) && hours >= 0)
    .map((hours) => sharedMinutes + hours * 60);

  if (durations.length === 0) return Math.round(sharedMinutes);
  return Math.round(durations.reduce((sum, minutes) => sum + minutes, 0) / durations.length);
}

/** Localized duration for the recipe-family hero and recipe cards. */
export function formatRecipeDuration(minutes: number, isFa: boolean): string {
  const safeMinutes = Math.max(0, Math.round(Number.isFinite(minutes) ? minutes : 0));
  const hours = Math.floor(safeMinutes / 60);
  const remainder = safeMinutes % 60;
  const number = (value: number) => isFa ? toPersianDigits(value) : String(value);

  if (hours === 0) {
    return isFa ? `${number(remainder)} دقیقه` : `${number(remainder)} min`;
  }
  if (remainder === 0) {
    return isFa ? `${number(hours)} ساعت` : `${number(hours)} h`;
  }
  return isFa
    ? `${number(hours)} ساعت و ${number(remainder)} دقیقه`
    : `${number(hours)} h ${number(remainder)} min`;
}

export function averageRecipeDurationLabel(recipe: RecipeFamily, isFa: boolean): string {
  return formatRecipeDuration(averageRecipeDurationMinutes(recipe), isFa);
}

/** Resolve a family's difficulty span from variation overrides and its default. */
export function recipeDifficultyRange(recipe: RecipeFamily): { min: Difficulty; max: Difficulty } {
  const levels = recipe.variations.map((variation) => variation.difficulty ?? recipe.difficulty);
  if (levels.length === 0) return { min: recipe.difficulty, max: recipe.difficulty };

  const sorted = [...levels].sort((a, b) => DIFFICULTY_ORDER.indexOf(a) - DIFFICULTY_ORDER.indexOf(b));
  return { min: sorted[0], max: sorted[sorted.length - 1] };
}

/** A single grade when equal; otherwise the inclusive localized grade range. */
export function formatRecipeDifficultyRange(
  recipe: RecipeFamily,
  label: (level: Difficulty) => string,
): string {
  const { min, max } = recipeDifficultyRange(recipe);
  const first = label(min);
  return min === max ? first : `${first} – ${label(max)}`;
}
