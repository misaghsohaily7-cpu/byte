import type { RecipeFamily, StepBlock, Variation } from "@/data/types";
import { scaledWaterAdd } from "@/lib/cook/guided-mode";

export type BrewMethodId =
  | "v60"
  | "chemex"
  | "french-press"
  | "aeropress"
  | "espresso"
  | "moka"
  | "turkish"
  | "cold-brew"
  | "generic";

export type BrewPhaseId =
  | "grind"
  | "rinse"
  | "bloom"
  | "pour"
  | "steep"
  | "press"
  | "pull"
  | "finish";

export interface BrewMethodMeta {
  id: BrewMethodId;
  labelFa: string;
  labelEn: string;
  codeTag: string;
}

export interface BrewPhaseMeta {
  id: BrewPhaseId;
  labelFa: string;
  labelEn: string;
  codeTag: string;
}

export const BREW_METHOD_META: Record<BrewMethodId, BrewMethodMeta> = {
  v60: { id: "v60", labelFa: "پوراور V60", labelEn: "V60 Pour-Over", codeTag: "BREW.V60" },
  chemex: { id: "chemex", labelFa: "کمکس", labelEn: "Chemex", codeTag: "BREW.CHMX" },
  "french-press": { id: "french-press", labelFa: "فرنچ‌پرس", labelEn: "French Press", codeTag: "BREW.FP" },
  aeropress: { id: "aeropress", labelFa: "ائروپرس", labelEn: "AeroPress", codeTag: "BREW.AERO" },
  espresso: { id: "espresso", labelFa: "اسپرسو", labelEn: "Espresso", codeTag: "BREW.ESP" },
  moka: { id: "moka", labelFa: "موکاپات", labelEn: "Moka Pot", codeTag: "BREW.MOKA" },
  turkish: { id: "turkish", labelFa: "قهوه ترک", labelEn: "Turkish / Cezve", codeTag: "BREW.CEZV" },
  "cold-brew": { id: "cold-brew", labelFa: "کلد برو", labelEn: "Cold Brew", codeTag: "BREW.COLD" },
  generic: { id: "generic", labelFa: "دم‌آوری دستی", labelEn: "Manual Brew", codeTag: "BREW.MANUAL" },
};

export const BREW_PHASE_META: Record<BrewPhaseId, BrewPhaseMeta> = {
  grind: { id: "grind", labelFa: "آسیاب و آماده‌سازی", labelEn: "Grind & Dose", codeTag: "PHASE.GRIND" },
  rinse: { id: "rinse", labelFa: "شستن فیلتر", labelEn: "Filter Rinse", codeTag: "PHASE.RINSE" },
  bloom: { id: "bloom", labelFa: "بلوم و گاززدایی", labelEn: "Bloom", codeTag: "PHASE.BLOOM" },
  pour: { id: "pour", labelFa: "ریزش کنترل‌شده", labelEn: "Controlled Pour", codeTag: "PHASE.POUR" },
  steep: { id: "steep", labelFa: "دم‌کشیدن", labelEn: "Steep", codeTag: "PHASE.STEEP" },
  press: { id: "press", labelFa: "فشار و عصاره‌گیری", labelEn: "Press", codeTag: "PHASE.PRESS" },
  pull: { id: "pull", labelFa: "عصاره‌گیری", labelEn: "Pull Shot", codeTag: "PHASE.PULL" },
  finish: { id: "finish", labelFa: "پایان و سرو", labelEn: "Drawdown & Serve", codeTag: "PHASE.SERVE" },
};

export interface BrewStageModel {
  method: BrewMethodId;
  methodMeta: BrewMethodMeta;
  phase: BrewPhaseId;
  phaseMeta: BrewPhaseMeta;
  tempC?: number;
  ratioLabel?: string;
  grindLabelFa?: string;
  grindLabelEn?: string;
  waterAddedG?: number;
  cumulativeWaterG?: number;
  totalWaterG?: number;
  fillRatio: number;
  timerRunning: boolean;
  timerProgress: number;
}

const METHOD_PATTERNS: Array<{ id: BrewMethodId; pattern: RegExp }> = [
  { id: "v60", pattern: /\bv60\b|\bhario\b|وی[\u200c ]?۶۰|پوراور|pour[\s-]?over|dripper/i },
  { id: "chemex", pattern: /\bchemex\b|کمکس/i },
  { id: "french-press", pattern: /french[\s-]?press|فرنچ[\u200c ]?پرس/i },
  { id: "aeropress", pattern: /aeropress|ائروپرس|آئروپرس/i },
  { id: "espresso", pattern: /espresso|اسپرسو/i },
  { id: "moka", pattern: /moka|موکاپات|موکا/i },
  { id: "turkish", pattern: /turkish|cezve|ibrik|ترک|جذوه/i },
  { id: "cold-brew", pattern: /cold[\s-]?brew|کلد[\u200c ]?برو/i },
];

/** Infer coffee/tea brew hardware from recipe slug, titles, tags, and variation metadata. */
export function inferBrewMethod(
  recipe: Pick<RecipeFamily, "slug" | "title_en" | "title_fa" | "category" | "tags">,
  variation?: Pick<Variation, "slug" | "name_en" | "name_fa">,
): BrewMethodId {
  const haystack = [
    recipe.slug,
    recipe.title_en,
    recipe.title_fa,
    recipe.category,
    ...(recipe.tags ?? []),
    variation?.slug ?? "",
    variation?.name_en ?? "",
    variation?.name_fa ?? "",
  ].join(" ");

  for (const rule of METHOD_PATTERNS) {
    if (rule.pattern.test(haystack)) return rule.id;
  }
  return "generic";
}

/** Resolve granular Brew Phase from explicit mode_stage and step text cues. */
export function resolveBrewPhase(
  step: Pick<StepBlock, "text_en" | "text_fa" | "mode_stage">,
  resolvedStage?: StepBlock["mode_stage"],
): BrewPhaseId {
  const stage = step.mode_stage ?? resolvedStage;
  const text = `${step.text_en ?? ""} ${step.text_fa ?? ""}`;

  if (/\b(?:grind|dose|weigh)\b|آسیاب|وزن کردن دانه/i.test(text) && stage !== "bloom" && stage !== "pour") {
    return "grind";
  }
  if (/\b(?:rinse|wet the filter|pre-?wet)\b|خیس کردن فیلتر|شستن فیلتر/i.test(text)) {
    return "rinse";
  }
  if (stage === "bloom" || /\bbloom\b|بلوم|گاززدایی/i.test(text)) {
    return "bloom";
  }
  if (/\b(?:press|plunge)\b|فشار|پیستون/i.test(text)) {
    return "press";
  }
  if (/\b(?:pull|extract|shot)\b|عصاره[\u200c ]?گیری|شات/i.test(text)) {
    return "pull";
  }
  if (stage === "pour") return "pour";
  if (stage === "steep") return "steep";
  if (stage === "finish") return "finish";
  if (/\bpour\b|ریختن|ریزش/i.test(text)) return "pour";
  if (/\bsteep\b|خیساندن|دم کشیدن/i.test(text)) return "steep";
  if (/\b(?:serve|swirl|drawdown)\b|سرو|نوش جان/i.test(text)) return "finish";
  return "pour";
}

/** Sum scaled per-step water additions across the variation for fill-level telemetry. */
export function computeTotalBrewWaterG(
  steps: readonly Pick<StepBlock, "locked" | "water_add_g">[],
  scaleFactor: number,
): number | undefined {
  let total = 0;
  let count = 0;
  for (const step of steps) {
    if (step.locked) continue;
    const add = scaledWaterAdd(step as StepBlock, scaleFactor);
    if (add !== undefined && add > 0) {
      total += add;
      count += 1;
    }
  }
  return count > 0 ? Math.round(total * 10) / 10 : undefined;
}

export function buildBrewStageModel({
  recipe,
  variation,
  step,
  resolvedStage,
  waterAdded,
  cumulativeWaterG,
  totalWaterG,
  timerRunning = false,
  timerProgress = 0,
}: {
  recipe: Pick<RecipeFamily, "slug" | "title_en" | "title_fa" | "category" | "tags" | "brew_params">;
  variation?: Pick<Variation, "slug" | "name_en" | "name_fa" | "ratio_label">;
  step: Pick<StepBlock, "text_en" | "text_fa" | "mode_stage">;
  resolvedStage?: StepBlock["mode_stage"];
  waterAdded?: number;
  cumulativeWaterG?: number;
  totalWaterG?: number;
  timerRunning?: boolean;
  timerProgress?: number;
}): BrewStageModel {
  const method = inferBrewMethod(recipe, variation);
  const phase = resolveBrewPhase(step, resolvedStage);

  let fillRatio = 0.25;
  if (cumulativeWaterG !== undefined && totalWaterG !== undefined && totalWaterG > 0) {
    fillRatio = Math.min(1, Math.max(0.08, cumulativeWaterG / totalWaterG));
  } else if (phase === "grind") {
    fillRatio = 0.1;
  } else if (phase === "rinse") {
    fillRatio = 0.16;
  } else if (phase === "bloom") {
    fillRatio = 0.28;
  } else if (phase === "pour" || phase === "steep") {
    fillRatio = 0.64;
  } else if (phase === "press" || phase === "pull" || phase === "finish") {
    fillRatio = 0.88;
  }

  return {
    method,
    methodMeta: BREW_METHOD_META[method],
    phase,
    phaseMeta: BREW_PHASE_META[phase],
    tempC: recipe.brew_params?.temp_c,
    ratioLabel: variation?.ratio_label ?? recipe.brew_params?.ratio_label,
    grindLabelFa: recipe.brew_params?.grind_fa,
    grindLabelEn: recipe.brew_params?.grind_en,
    waterAddedG: waterAdded,
    cumulativeWaterG,
    totalWaterG,
    fillRatio,
    timerRunning,
    timerProgress: Math.min(1, Math.max(0, timerProgress)),
  };
}
