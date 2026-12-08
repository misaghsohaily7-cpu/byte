import type { StepBlock } from "@/data/types";
import type { GuidedMode } from "@/lib/cook/guided-mode";

export type CookPixelSceneId =
  | "chop"
  | "whisk"
  | "stir"
  | "knead"
  | "shape"
  | "ferment"
  | "preheat"
  | "bake"
  | "boil"
  | "fry"
  | "grill"
  | "steam"
  | "season"
  | "measure"
  | "bloom"
  | "pour"
  | "steep"
  | "shake"
  | "blend"
  | "strain"
  | "chill"
  | "serve";

export type CookPixelTone = "warm" | "heat" | "cool" | "brew" | "fresh";

export interface CookPixelSceneMeta {
  id: CookPixelSceneId;
  labelFa: string;
  labelEn: string;
  codeTag: string;
  tone: CookPixelTone;
}

export const COOK_PIXEL_SCENE_IDS: readonly CookPixelSceneId[] = [
  "chop",
  "whisk",
  "stir",
  "knead",
  "shape",
  "ferment",
  "preheat",
  "bake",
  "boil",
  "fry",
  "grill",
  "steam",
  "season",
  "measure",
  "bloom",
  "pour",
  "steep",
  "shake",
  "blend",
  "strain",
  "chill",
  "serve",
] as const;

export const COOK_PIXEL_SCENES: Record<CookPixelSceneId, CookPixelSceneMeta> = {
  chop: {
    id: "chop",
    labelFa: "خرد کردن و آماده‌سازی",
    labelEn: "Chop & Prep",
    codeTag: "ACT.CHOP",
    tone: "fresh",
  },
  whisk: {
    id: "whisk",
    labelFa: "هم‌زدن و هوا دادن",
    labelEn: "Whisk & Whip",
    codeTag: "ACT.WHISK",
    tone: "warm",
  },
  stir: {
    id: "stir",
    labelFa: "هم‌زدن یکنواخت",
    labelEn: "Stir & Fold",
    codeTag: "ACT.STIR",
    tone: "warm",
  },
  knead: {
    id: "knead",
    labelFa: "ورز دادن خمیر",
    labelEn: "Knead Dough",
    codeTag: "ACT.KNEAD",
    tone: "warm",
  },
  shape: {
    id: "shape",
    labelFa: "شکل‌دهی و پهن کردن",
    labelEn: "Shape & Roll",
    codeTag: "ACT.SHAPE",
    tone: "warm",
  },
  ferment: {
    id: "ferment",
    labelFa: "تخمیر و پف خمیر",
    labelEn: "Ferment & Rise",
    codeTag: "ACT.RISE",
    tone: "warm",
  },
  preheat: {
    id: "preheat",
    labelFa: "پیش‌گرم کردن فر",
    labelEn: "Preheat Oven",
    codeTag: "ACT.HEAT",
    tone: "heat",
  },
  bake: {
    id: "bake",
    labelFa: "پخت در فر",
    labelEn: "Oven Bake",
    codeTag: "ACT.BAKE",
    tone: "heat",
  },
  boil: {
    id: "boil",
    labelFa: "جوشاندن و پخت آرام",
    labelEn: "Boil & Simmer",
    codeTag: "ACT.BOIL",
    tone: "heat",
  },
  fry: {
    id: "fry",
    labelFa: "تفت و سرخ کردن",
    labelEn: "Sauté & Sear",
    codeTag: "ACT.FRY",
    tone: "heat",
  },
  grill: {
    id: "grill",
    labelFa: "گریل و کباب کردن",
    labelEn: "Grill & Char",
    codeTag: "ACT.GRILL",
    tone: "heat",
  },
  steam: {
    id: "steam",
    labelFa: "بخارپز و دم‌کنی",
    labelEn: "Steam Cook",
    codeTag: "ACT.STEAM",
    tone: "heat",
  },
  season: {
    id: "season",
    labelFa: "طعم‌دار کردن و ادویه",
    labelEn: "Season & Spice",
    codeTag: "ACT.SPICE",
    tone: "fresh",
  },
  measure: {
    id: "measure",
    labelFa: "اندازه‌گیری و پیمانه",
    labelEn: "Weigh & Build",
    codeTag: "ACT.SCALE",
    tone: "fresh",
  },
  bloom: {
    id: "bloom",
    labelFa: "بلوم قهوه",
    labelEn: "Coffee Bloom",
    codeTag: "ACT.BLOOM",
    tone: "brew",
  },
  pour: {
    id: "pour",
    labelFa: "ریزش آب",
    labelEn: "Pour Over",
    codeTag: "ACT.POUR",
    tone: "brew",
  },
  steep: {
    id: "steep",
    labelFa: "دم کشیدن و عصاره‌گیری",
    labelEn: "Steep & Infuse",
    codeTag: "ACT.STEEP",
    tone: "brew",
  },
  shake: {
    id: "shake",
    labelFa: "شیک کردن نوشیدنی",
    labelEn: "Shake & Chill",
    codeTag: "ACT.SHAKE",
    tone: "cool",
  },
  blend: {
    id: "blend",
    labelFa: "مخلوط‌کن و پوره",
    labelEn: "Blend Smooth",
    codeTag: "ACT.BLEND",
    tone: "fresh",
  },
  strain: {
    id: "strain",
    labelFa: "صاف و الک کردن",
    labelEn: "Strain & Sift",
    codeTag: "ACT.SIFT",
    tone: "cool",
  },
  chill: {
    id: "chill",
    labelFa: "استراحت و خنک کردن",
    labelEn: "Chill & Rest",
    codeTag: "ACT.CHILL",
    tone: "cool",
  },
  serve: {
    id: "serve",
    labelFa: "سرو و تزئین نهایی",
    labelEn: "Plate & Serve",
    codeTag: "ACT.SERVE",
    tone: "fresh",
  },
};

function normalizeStepText(input: string): string {
  return input
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .toLowerCase();
}

type SceneRule = {
  scene: CookPixelSceneId;
  pattern: RegExp;
};

const SCENE_RULES: SceneRule[] = [
  { scene: "bloom", pattern: /\bbloom\b|wet the grounds|بلوم|خیس\s*کردن\s*قهوه/i },
  { scene: "shake", pattern: /\bshake(?:r)?\b|شیکر|تکان\s*بدهید|تکان\s*دهید/i },
  { scene: "blend", pattern: /\bblend(?:er)?\b|\bpuree\b|مخلوط\s*کن|بلندر|پوره\s*کنید/i },
  { scene: "strain", pattern: /\bstrain(?:er)?\b|\bsift\b|fine[- ]mesh|الک\s*کنید|صاف\s*کنید|از\s*صافی/i },
  { scene: "knead", pattern: /\bknead\b|stretch and fold|ورز\s*(?:بدهید|دهید|بزنید)|جمع\s*و\s*تا/i },
  { scene: "preheat", pattern: /\bpreheat\b|پیش\s*گرم|از\s*قبل\s*گرم/i },
  { scene: "ferment", pattern: /\bferment|\bproof(?:ing)?\b|bulk\s*rise|double\s*in\s*size|تخمیر|پروف|ور\s*آمدن|حجم.*دو\s*برابر/i },
  { scene: "shape", pattern: /\bshape\b|\broll\s*out\b|\bscore\b|\bbraid\b|پهن\s*کنید|وردنه|شکل\s*بدهید|چانه|داخل\s*قالب/i },
  { scene: "grill", pattern: /\bgrill\b|\bchar\b|\bbroil\b|کباب|گریل|ذغال|منقل/i },
  { scene: "steam", pattern: /\bsteam(?:er)?\b|بخارپز|بخار\s*پز|دم\s*کنی|دم‌کنی/i },
  { scene: "chop", pattern: /\bchop\b|\bdice\b|\bslice\b|\bmince\b|\bpeel\b|\bgrate\b|خرد\s*کنید|نگینی|خلال|پوست\s*بگیرید|رنده\s*کنید|برش\s*بزنید/i },
  { scene: "bake", pattern: /\bbake\b|into\s*the\s*oven|center\s*rack|golden\s*brown|در\s*فر|داخل\s*فر|طبقه\s*وسط\s*فر/i },
  { scene: "fry", pattern: /\bfry\b|\bsaut[eé]\b|\bsear\b|heat\s*(?:the\s*)?(?:oil|butter|pan|skillet)|تفت|سرخ\s*کنید|داغ\s*کنید|روغن.*تابه|توی\s*تابه/i },
  { scene: "boil", pattern: /\bboil\b|\bsimmer\b|\bbraise\b|\bpoach\b|جوش|قل\s*بزند|بجوشانید|شعله\s*ملایم|داخل\s*قابلمه/i },
  { scene: "whisk", pattern: /\bwhisk\b|\bwhip\b|\bbeat\b|\bcream\b|همزن|فوم|پف\s*کند|سفیده.*بزنید/i },
  { scene: "measure", pattern: /\bweigh\b|\bmeasure\b|\bscale\b|ترازو|وزن\s*کنید|پیمانه\s*بزنید/i },
  { scene: "pour", pattern: /\bpour\b|\bpulse\b|spiral|hot\s*water|بریزید|ریزش/i },
  { scene: "steep", pattern: /\bsteep\b|\binfuse\b|\bimmersion\b|دم\s*بکشد|خیس\s*بخورد|عصاره/i },
  { scene: "season", pattern: /\bseason\b|\bsprinkle\b|salt\s*(?:and|&)\s*pepper|نمک|فلفل|ادویه|زردچوبه|مزه\s*دار/i },
  { scene: "chill", pattern: /\bchill\b|\bcool\b|\brefrigerate\b|\bice\b|\bmarinate\b|\brest\b|یخچال|خنک\s*(?:شود|کنید)|سرد\s*(?:شود|کنید)|تکه\s*های\s*یخ|مرینیت|استراحت/i },
  { scene: "stir", pattern: /\bstir\b|\bswirl\b|\bfold\b|\bmix\b|\bcombine\b|هم\s*بزنید|مخلوط\s*کنید|زیر\s*و\s*رو/i },
  { scene: "serve", pattern: /\bserve\b|\bplate\b|\bgarnish\b|\benjoy\b|سرو\s*کنید|نوش\s*جان|تزئین|بکشید\s*و/i },
];

const STAGE_TO_SCENE: Partial<Record<NonNullable<StepBlock["mode_stage"]>, CookPixelSceneId>> = {
  prep: "chop",
  heat: "fry",
  cook: "boil",
  rest: "chill",
  serve: "serve",
  mix: "whisk",
  ferment: "ferment",
  shape: "shape",
  proof: "ferment",
  preheat: "preheat",
  bake: "bake",
  cool: "chill",
  bloom: "bloom",
  pour: "pour",
  steep: "steep",
  finish: "serve",
  build: "measure",
  shake: "shake",
  stir: "stir",
  blend: "blend",
  strain: "strain",
  garnish: "serve",
};

const MODE_DEFAULT_SCENE: Record<GuidedMode, CookPixelSceneId> = {
  cook: "boil",
  bake: "bake",
  brew: "pour",
  mix: "stir",
};

/**
 * Infer the automatic animated pixel-art kitchen diorama from bilingual text cues,
 * explicit/inferred mode stage, and guided mode default (ignoring any manual override).
 */
export function inferCookPixelScene(
  step: Pick<StepBlock, "text_fa" | "text_en" | "mode_stage">,
  guidedMode: GuidedMode,
  resolvedStage?: StepBlock["mode_stage"],
): CookPixelSceneMeta {
  const combined = normalizeStepText(`${step.text_fa ?? ""} ${step.text_en ?? ""}`);
  for (const rule of SCENE_RULES) {
    if (rule.pattern.test(combined)) {
      if (rule.scene === "boil" && guidedMode === "bake" && !/جوش|قابلمه|\bboil\b|\bsimmer\b/i.test(combined)) {
        return COOK_PIXEL_SCENES.bake;
      }
      return COOK_PIXEL_SCENES[rule.scene];
    }
  }

  const stage = step.mode_stage ?? resolvedStage;
  if (stage && STAGE_TO_SCENE[stage]) {
    return COOK_PIXEL_SCENES[STAGE_TO_SCENE[stage]!];
  }

  return COOK_PIXEL_SCENES[MODE_DEFAULT_SCENE[guidedMode]];
}

/**
 * Resolve the Cook Mode animated pixel diorama for a step: uses an explicit admin
 * `pixel_scene` choice first, and falls back to automatic bilingual inference.
 */
export function resolveCookPixelScene(
  step: Pick<StepBlock, "text_fa" | "text_en" | "mode_stage" | "pixel_scene">,
  guidedMode: GuidedMode,
  resolvedStage?: StepBlock["mode_stage"],
): CookPixelSceneMeta {
  if (step.pixel_scene && COOK_PIXEL_SCENES[step.pixel_scene]) {
    return COOK_PIXEL_SCENES[step.pixel_scene];
  }
  return inferCookPixelScene(step, guidedMode, resolvedStage);
}

export interface CookStepCues {
  temperatureLabel?: string;
  heatLevel?: "low" | "medium" | "high";
  donenessFa?: string;
  donenessEn?: string;
}

const DIGIT_MAP: Record<string, string> = {
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

function toAscii(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_MAP[ch] ?? ch);
}

const DONENESS_CUES: Array<{ pattern: RegExp; fa: string; en: string }> = [
  { pattern: /golden\s*brown|golden|طلایی/i, fa: "تا طلایی شدن", en: "Until golden" },
  { pattern: /double\s*in\s*size|doubled|دو\s*برابر/i, fa: "تا دو برابر شدن حجم", en: "Until doubled" },
  { pattern: /\bthicken|\breduced?\b|غلیظ|جا\s*بیفتد/i, fa: "تا غلیظ شدن", en: "Until thickened" },
  { pattern: /\btranslucent|\bsoften|شفاف|سبک\s*شود/i, fa: "تا شفاف و نرم شدن", en: "Until translucent" },
  { pattern: /\bfragrant|\baromatic|عطر(?:ش)?\s*بلند/i, fa: "تا بلند شدن عطر", en: "Until fragrant" },
  { pattern: /\bcrisp(?:y)?\b|ترد\s*شود/i, fa: "تا ترد شدن", en: "Until crisp" },
  { pattern: /\bsimmer|\bboil(?:ing)?\b|قل\s*بزند|به\s*جوش/i, fa: "تا به جوش آمدن", en: "Until simmering" },
];

/** Extract smart culinary cues (temperature, stove heat intensity, visual doneness target) from a step. */
export function extractStepCues(
  step: Pick<StepBlock, "text_fa" | "text_en">,
): CookStepCues {
  const combined = normalizeStepText(toAscii(`${step.text_fa ?? ""} ${step.text_en ?? ""}`));
  const cues: CookStepCues = {};

  const tempMatch =
    combined.match(/\b(\d{2,3})\s*°\s*([cf])\b/i) ??
    combined.match(/\b(\d{2,3})\s*(?:درجه(?:\s*سانتی[‌\s]*گراد)?|celsius|fahrenheit)\b/i);
  if (tempMatch) {
    const num = Number(tempMatch[1]);
    if (Number.isFinite(num) && num >= 30 && num <= 550) {
      const unit = tempMatch[2]?.toUpperCase() === "F" || /fahrenheit/i.test(tempMatch[0]) ? "F" : "C";
      cues.temperatureLabel = `${num}°${unit}`;
    }
  }

  if (/low\s*heat|gentle\s*heat|simmer|حرارت\s*(?:کم|ملایم|آرام)|شعله\s*(?:کم|ملایم|آرام)/i.test(combined)) {
    cues.heatLevel = "low";
  } else if (/high\s*heat|roaring|intense\s*heat|حرارت\s*(?:زیاد|بالا|تند)|شعله\s*(?:زیاد|بالا|تند)/i.test(combined)) {
    cues.heatLevel = "high";
  } else if (/medium(?:[- ]high|[- ]low)?\s*heat|حرارت\s*متوسط|شعله\s*متوسط/i.test(combined)) {
    cues.heatLevel = "medium";
  }

  for (const cue of DONENESS_CUES) {
    if (cue.pattern.test(combined)) {
      cues.donenessFa = cue.fa;
      cues.donenessEn = cue.en;
      break;
    }
  }

  return cues;
}
