import type { RecipeFamily, StepBlock, Variation } from "@/data/types";
import type { ScaleTarget } from "@/lib/cook/scaler";

export type GuidedMode = "cook" | "bake" | "brew" | "mix";

export const GUIDED_MODES: GuidedMode[] = ["cook", "bake", "brew", "mix"];

const STAGES_BY_MODE: Record<GuidedMode, ReadonlySet<string>> = {
  cook: new Set(["prep", "heat", "cook", "rest", "serve"]),
  bake: new Set(["mix", "ferment", "shape", "proof", "preheat", "bake", "cool"]),
  brew: new Set(["bloom", "pour", "steep", "finish"]),
  mix: new Set(["build", "shake", "stir", "blend", "strain", "garnish"]),
};

const STRICT_BAKE_STAGES = new Set(["ferment", "shape", "proof", "preheat", "bake"]);
const OVEN_BAKE_TEXT_RE = /\b(?:bake|baking|oven|preheat)\b|در فر|دمای فر|پیش[\u200c ]?گرم/i;

export function isGuidedMode(value: string): value is GuidedMode {
  return GUIDED_MODES.includes(value as GuidedMode);
}

export function defaultGuidedMode(vertical: string): GuidedMode {
  switch (vertical.trim().toLowerCase()) {
    case "bakery":
    case "pastry":
      return "bake";
    case "coffee":
      return "brew";
    case "drinks":
      return "mix";
    case "cooking":
    case "health":
    default:
      return "cook";
  }
}

export function hasBakingSignals(variation: Variation): boolean {
  if (variation.baking_profile || variation.measure_mode === "bakers") {
    return true;
  }
  return variation.steps.some((step) => {
    if (step.locked) return false;
    if (step.mode_stage && STRICT_BAKE_STAGES.has(step.mode_stage)) {
      return true;
    }
    return OVEN_BAKE_TEXT_RE.test(`${step.text_en ?? ""} ${step.text_fa ?? ""}`);
  });
}

/** Resolve the single best primary guided mode for a recipe + variation. */
export function resolveRecipeGuidedMode(
  recipe: Pick<RecipeFamily, "vertical">,
  variation?: Variation,
): GuidedMode {
  const vertical = recipe.vertical.trim().toLowerCase();
  if (vertical === "coffee") return "brew";
  if (vertical === "drinks") return "mix";
  if (vertical === "bakery") return "bake";
  if (vertical === "pastry") {
    if (variation && !hasBakingSignals(variation)) return "cook";
    return "bake";
  }
  return "cook";
}

export function shouldRedirectLegacyCook(vertical: string, explicitMode: string | undefined): boolean {
  return defaultGuidedMode(vertical) !== "cook" && explicitMode !== "cook";
}

export function guidedModeLabel(mode: GuidedMode, isFa: boolean): string {
  const labels: Record<GuidedMode, [string, string]> = {
    cook: ["حالت آشپزی", "Cook Mode"],
    bake: ["حالت پخت", "Bake Mode"],
    brew: ["حالت دم‌آوری", "Brew Mode"],
    mix: ["حالت ترکیب", "Mix Mode"],
  };
  return labels[mode][isFa ? 0 : 1];
}

export function guidedModeStartLabel(mode: GuidedMode, isFa: boolean): string {
  const labels: Record<GuidedMode, [string, string]> = {
    cook: ["شروع آشپزی", "Start cooking"],
    bake: ["شروع پخت", "Start baking"],
    brew: ["شروع دم‌آوری", "Start brewing"],
    mix: ["شروع ترکیب", "Start mixing"],
  };
  return labels[mode][isFa ? 0 : 1];
}

export function guidedModeFinishLabel(mode: GuidedMode, isFa: boolean): string {
  const labels: Record<GuidedMode, [string, string]> = {
    cook: ["پایان و نوش جان", "Finish cooking"],
    bake: ["پایان پخت", "Finish baking"],
    brew: ["پایان دم‌آوری", "Finish brewing"],
    mix: ["پایان ترکیب", "Finish mixing"],
  };
  return labels[mode][isFa ? 0 : 1];
}

export function guidedModeDoneHeadline(mode: GuidedMode, isFa: boolean): string {
  const labels: Record<GuidedMode, [string, string]> = {
    cook: ["نوش جان!", "Enjoy your meal!"],
    bake: ["نوش جان! پخت عالی بود", "Fresh out of the oven!"],
    brew: ["نوش جان! دم‌آوری کامل شد", "Brew complete — enjoy!"],
    mix: ["نوش جان! نوشیدنی آماده است", "Drink is ready — enjoy!"],
  };
  return labels[mode][isFa ? 0 : 1];
}

export interface GuidedQuickTimerPreset {
  seconds: number;
  labelFa: string;
  labelEn: string;
}

export function guidedModeQuickTimerPresets(mode: GuidedMode): GuidedQuickTimerPreset[] {
  if (mode === "brew") {
    return [
      { seconds: 30, labelFa: "+۳۰ ث", labelEn: "+30s" },
      { seconds: 45, labelFa: "+۴۵ ث", labelEn: "+45s" },
      { seconds: 60, labelFa: "+۱ د", labelEn: "+1m" },
      { seconds: 120, labelFa: "+۲ د", labelEn: "+2m" },
    ];
  }
  if (mode === "bake") {
    return [
      { seconds: 300, labelFa: "+۵ د", labelEn: "+5m" },
      { seconds: 900, labelFa: "+۱۵ د", labelEn: "+15m" },
      { seconds: 1800, labelFa: "+۳۰ د", labelEn: "+30m" },
      { seconds: 3600, labelFa: "+۶۰ د", labelEn: "+60m" },
    ];
  }
  if (mode === "mix") {
    return [
      { seconds: 30, labelFa: "+۳۰ ث", labelEn: "+30s" },
      { seconds: 60, labelFa: "+۱ د", labelEn: "+1m" },
      { seconds: 120, labelFa: "+۲ د", labelEn: "+2m" },
      { seconds: 300, labelFa: "+۵ د", labelEn: "+5m" },
    ];
  }
  return [
    { seconds: 180, labelFa: "+۳ د", labelEn: "+3m" },
    { seconds: 300, labelFa: "+۵ د", labelEn: "+5m" },
    { seconds: 600, labelFa: "+۱۰ د", labelEn: "+10m" },
    { seconds: 900, labelFa: "+۱۵ د", labelEn: "+15m" },
  ];
}

export function guidedModeHref(recipeSlug: string, variationSlug: string, mode: GuidedMode): string {
  // `mode=cook` distinguishes a deliberate Cook selection from pre-multi-mode
  // links to `/cook`, which are redirected to the recipe's vertical default.
  return `/recipes/${encodeURIComponent(recipeSlug)}/${mode}?variation=${encodeURIComponent(variationSlug)}&mode=${mode}`;
}

export function modeStageLabel(mode: GuidedMode, stage: StepBlock["mode_stage"], isFa: boolean): string | null {
  if (!stage || !STAGES_BY_MODE[mode].has(stage)) return null;
  const labels: Record<string, [string, string]> = {
    prep: ["آماده‌سازی", "Prep"], heat: ["حرارت", "Heat"], cook: ["پخت", "Cook"], rest: ["استراحت", "Rest"], serve: ["سرو", "Serve"],
    mix: ["مخلوط‌کردن", "Mix"], ferment: ["تخمیر", "Ferment"], shape: ["شکل‌دهی", "Shape"], proof: ["استراحت نهایی", "Final proof"], preheat: ["پیش‌گرم‌کردن", "Preheat"], bake: ["پخت در فر", "Bake"], cool: ["خنک‌کردن", "Cool"],
    bloom: ["بلوم", "Bloom"], pour: ["ریزش آب", "Pour"], steep: ["خیساندن", "Steep"], finish: ["پایان", "Finish"],
    build: ["ساخت", "Build"], shake: ["شیک", "Shake"], stir: ["هم‌زدن", "Stir"], blend: ["مخلوط‌کردن", "Blend"], strain: ["صاف‌کردن", "Strain"], garnish: ["تزئین", "Garnish"],
  };
  return labels[stage][isFa ? 0 : 1];
}

function hasStage(variation: Variation, mode: GuidedMode): boolean {
  return variation.steps.some((step) => !step.locked && !!step.mode_stage && STAGES_BY_MODE[mode].has(step.mode_stage));
}

export function isGuidedModeCompatible(recipe: RecipeFamily, variation: Variation, mode: GuidedMode): boolean {
  const vertical = recipe.vertical.trim().toLowerCase();
  const primary = resolveRecipeGuidedMode(recipe, variation);
  if (mode === primary) return true;

  // Keep specialized verticals distinct without cluttering irrelevant modes
  if (vertical === "coffee" || vertical === "drinks") {
    return false;
  }
  if (vertical === "bakery" && variation.measure_mode === "bakers") {
    return false;
  }
  if (vertical === "pastry") {
    return false;
  }

  if (mode === "cook") return true;
  if (mode === "bake") {
    return Boolean(variation.baking_profile) || (variation.measure_mode === "bakers" && variation.formula.items.length > 0) || hasStage(variation, "bake");
  }
  if (mode === "brew") return Boolean(recipe.brew_params) && hasStage(variation, "brew");
  return Boolean(recipe.serve_params) && hasStage(variation, "mix");
}

export function availableGuidedModes(recipe: RecipeFamily, variation: Variation): GuidedMode[] {
  return GUIDED_MODES.filter((mode) => isGuidedModeCompatible(recipe, variation, mode));
}

/** Locked previews should resolve to the recipe paywall, never an empty cook UI. */
export function isGuidedContentLocked(recipe: RecipeFamily, variation: Variation): boolean {
  return Boolean(recipe.content_locked || variation.content_locked);
}

export function stepDurationSeconds(step: StepBlock): number | undefined {
  if (typeof step.duration_seconds === "number" && Number.isFinite(step.duration_seconds) && step.duration_seconds > 0) {
    return Math.floor(step.duration_seconds);
  }
  if (typeof step.timer_min === "number" && Number.isFinite(step.timer_min) && step.timer_min > 0) {
    return Math.floor(step.timer_min * 60);
  }
  return undefined;
}

export function guidedScaleFactor(formula: Variation["formula"], measureMode: Variation["measure_mode"], servings: number, target: ScaleTarget): number {
  if (measureMode === "ratio") return target.cups && target.cups > 0 ? target.cups : 1;
  if (measureMode === "bakers") {
    const baseWeight = formula.target.pieces * formula.target.weight_per_piece_g;
    const desiredWeight = (target.pieces ?? formula.target.pieces) * (target.weightPerPieceG ?? formula.target.weight_per_piece_g);
    return baseWeight > 0 && desiredWeight > 0 ? desiredWeight / baseWeight : 1;
  }
  const baseServings = servings > 0 ? servings : 4;
  const desiredServings = target.servings && target.servings > 0 ? target.servings : baseServings;
  return desiredServings / baseServings;
}

export function scaledWaterAdd(step: StepBlock, factor: number): number | undefined {
  if (typeof step.water_add_g !== "number" || !Number.isFinite(step.water_add_g) || step.water_add_g < 0) return undefined;
  return Math.round(step.water_add_g * factor * 10) / 10;
}
