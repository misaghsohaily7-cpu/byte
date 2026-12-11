import type { StepBlock } from "../../data/types";
import { defaultGuidedMode, type GuidedMode } from "./guided-mode";

export const MODE_STAGE_OPTIONS = [
  ["prep", "Cook · آماده‌سازی"], ["heat", "Cook · حرارت"], ["cook", "Cook · پخت"], ["rest", "Cook · استراحت"], ["serve", "Cook · سرو"],
  ["mix", "Bake · مخلوط‌کردن"], ["ferment", "Bake · تخمیر"], ["shape", "Bake · شکل‌دهی"], ["proof", "Bake · استراحت نهایی"], ["preheat", "Bake · پیش‌گرم‌کردن"], ["bake", "Bake · پخت"], ["cool", "Bake · خنک‌کردن"],
  ["bloom", "Brew · بلوم"], ["pour", "Brew · ریزش"], ["steep", "Brew · خیساندن"], ["finish", "Brew · پایان"],
  ["build", "Mix · ساخت"], ["shake", "Mix · شیک"], ["stir", "Mix · هم‌زدن"], ["blend", "Mix · مخلوط‌کردن"], ["strain", "Mix · صاف‌کردن"], ["garnish", "Mix · تزئین"],
] as const;

const DIGIT_MAP: Record<string, string> = {
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
};

function toAsciiDigits(input: string): string {
  return input.replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_MAP[ch] ?? ch);
}

type TimingCandidate = {
  timer_min?: number;
  duration_seconds?: number;
  score: number;
};

function midpoint(a: number, b: number | undefined): number {
  return b !== undefined && Number.isFinite(b) ? (a + b) / 2 : a;
}

function collectTimingMatches(text: string): TimingCandidate[] {
  const normalized = toAsciiDigits(text).toLowerCase();
  const candidates: TimingCandidate[] = [];

  const scan = (
    regex: RegExp,
    toCandidate: (a: number, b: number | undefined) => { timer_min?: number; duration_seconds?: number } | null,
    baseScore: number,
  ) => {
    for (const match of normalized.matchAll(regex)) {
      const a = Number(match[1]);
      const b = match[2] !== undefined ? Number(match[2]) : undefined;
      if (!Number.isFinite(a) || a <= 0) continue;
      if (b !== undefined && (!Number.isFinite(b) || b < a || b > a * 5)) continue;
      const built = toCandidate(a, b);
      if (!built) continue;
      const prefix = normalized.slice(Math.max(0, (match.index ?? 0) - 24), match.index ?? 0);
      const hasContext = /(?:for|about|around|approx|until|rest|cook|bake|boil|simmer|chill|marinate|steam|fry|sear|roast|steep|حدود|به مدت|تا|دقیقاً)\s*$/i.test(prefix);
      candidates.push({ ...built, score: baseScore + (hasContext ? 10 : 0) });
    }
  };

  // Explicit hours + minutes (e.g., "1 hour 30 minutes" / "1 ساعت و 30 دقیقه")
  scan(
    /\b(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|hr|ساعت)\s*(?:and|و)?\s*(\d+)\s*(?:minutes?|mins?|min|دقیقه)\b/gi,
    (h, m) => {
      const total = Math.round(h * 60 + (m ?? 0));
      return total >= 1 && total <= 1440 ? { timer_min: total } : null;
    },
    30,
  );

  // Minute ranges or single minutes
  scan(
    /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:(?:-|–|to|or|تا)\s*(\d+(?:\.\d+)?)\s*)?(?:minutes?|mins?|min|دقیقه|دقیقه‌ای)(?!\w)/gi,
    (a, b) => {
      const mins = Math.round(midpoint(a, b));
      return mins >= 1 && mins <= 1440 ? { timer_min: mins } : null;
    },
    20,
  );

  // Hour ranges or single hours
  scan(
    /(?:^|[^\d.])(\d+(?:\.\d+)?)\s*(?:(?:-|–|to|or|تا)\s*(\d+(?:\.\d+)?)\s*)?(?:hours?|hrs?|hr|ساعت)(?!\w)/gi,
    (a, b) => {
      const mins = Math.round(midpoint(a, b) * 60);
      return mins >= 1 && mins <= 1440 ? { timer_min: mins } : null;
    },
    18,
  );

  // Second ranges or single seconds (short precision steps 10..180s)
  scan(
    /(?:^|[^\d.])(\d+)\s*(?:(?:-|–|to|or|تا)\s*(\d+)\s*)?(?:seconds?|secs?|sec|ثانیه)(?!\w)/gi,
    (a, b) => {
      const secs = Math.round(midpoint(a, b));
      return secs >= 10 && secs <= 180 ? { duration_seconds: secs } : null;
    },
    8,
  );

  return candidates;
}

/** Extract an implicit countdown duration from EN/FA step instructions without touching existing timers. */
export function inferStepTiming(
  step: Pick<StepBlock, "text_en" | "text_fa" | "timer_min" | "duration_seconds">,
): { timer_min?: number; duration_seconds?: number } {
  if ((step.duration_seconds ?? 0) > 0 || (step.timer_min ?? 0) > 0) {
    return {};
  }
  const matches = [
    ...collectTimingMatches(step.text_en ?? ""),
    ...collectTimingMatches(step.text_fa ?? ""),
  ];
  if (matches.length === 0) return {};
  matches.sort((a, b) => b.score - a.score);
  const best = matches[0];
  if (best.timer_min !== undefined) return { timer_min: best.timer_min };
  if (best.duration_seconds !== undefined) return { duration_seconds: best.duration_seconds };
  return {};
}

type StageRule<T extends StepBlock["mode_stage"]> = {
  stage: T;
  pattern: RegExp;
};

const BAKE_RULES: StageRule<NonNullable<StepBlock["mode_stage"]>>[] = [
  { stage: "preheat", pattern: /\bpreheat\b|پیش[‌\s]*گرم/i },
  { stage: "cool", pattern: /\bcool(?:ing)?\b|wire rack|خنک\s*شود|خنک\s*کنید/i },
  { stage: "proof", pattern: /final rise|second rise|\bproof(?:ing)?\b|استراحت نهایی|پروف/i },
  { stage: "bake", pattern: /\bbake\b|golden brown|into the oven|center rack|در فر|بپزید/i },
  { stage: "shape", pattern: /\bshape\b|roll out|\bbraid\b|\bscore\b|divide into|baking pan|line with parchment|پهن کنید|شکل بدهید|قالب/i },
  { stage: "ferment", pattern: /\brise\b|\bferment|double in size|bulk fermentation|autolyse|overnight|chill.*dough|تخمیر|حجم.*دو برابر/i },
  { stage: "mix", pattern: /\bmix\b|\bwhisk\b|\bcombine\b|\bknead\b|\bbeat\b|\bcream\b|\bfold\b|مخلوط|ورز بدهید|هم بزنید/i },
];

const BREW_RULES: StageRule<NonNullable<StepBlock["mode_stage"]>>[] = [
  { stage: "bloom", pattern: /\bbloom\b|wet the grounds|بلوم|خیس کردن قهوه/i },
  { stage: "steep", pattern: /\bsteep\b|\binfuse\b|\bbrew\b|\bimmersion\b|دم\s*بکشد|خیساندن/i },
  { stage: "pour", pattern: /\bpour\b|\bpulse\b|spiral|hot water|بریزید|ریزش/i },
  { stage: "finish", pattern: /\bserve\b|\bstrain\b|\bpress\b|\bplunge\b|\benjoy\b|سرو|صاف|پایان/i },
];

const MIX_RULES: StageRule<NonNullable<StepBlock["mode_stage"]>>[] = [
  { stage: "garnish", pattern: /\bgarnish\b|top with|\brim\b|\bserve\b|تزئین|سرو/i },
  { stage: "strain", pattern: /\bstrain\b|double[- ]strain|fine mesh|صاف کنید/i },
  { stage: "blend", pattern: /\bblend\b|\bpuree\b|\bblender\b|مخلوط[‌\s]*کن|بلندر/i },
  { stage: "shake", pattern: /\bshake\b|\bshaker\b|شیکر|تکان بدهید/i },
  { stage: "stir", pattern: /\bstir\b|\bswirl\b|هم بزنید/i },
  { stage: "build", pattern: /\badd\b|\bfill\b|\bpour\b|\bice\b|\bglass\b|\bmuddle\b|اضافه کنید|لیوان|یخ/i },
];

const COOK_RULES: StageRule<NonNullable<StepBlock["mode_stage"]>>[] = [
  { stage: "serve", pattern: /\bserve\b|\bplate\b|\bgarnish\b|\benjoy\b|slice carefully and plac|سرو کنید|نوش جان|بچینید/i },
  { stage: "rest", pattern: /\brest\b|\bmarinate\b|\brefrigerate\b|\bchill\b|let stand|set aside|overnight|shock.*ice bath|استراحت|مرینیت|در یخچال|سرد شود/i },
  { stage: "heat", pattern: /\bpreheat\b|heat (?:the )?(?:oil|butter|pan|oven)|bring to a boil|over (?:medium|high|low) heat|melt (?:the )?butter|گرم کنید|داغ کنید|به جوش|پیش[‌\s]*گرم/i },
  { stage: "cook", pattern: /\bcook\b|\bfry\b|\bsaut[eé]\b|\bsimmer\b|\bboil\b|\broast\b|\bgrill\b|\bsear\b|\bbake\b|\bbroil\b|\bsteam\b|\bbraise\b|\bchar\b|بپزید|سرخ کنید|تفت|کباب|بجوشانید|دم بکش/i },
  { stage: "prep", pattern: /\bchop\b|\bdice\b|\bslice\b|\bmince\b|\bwhisk\b|\bcombine\b|\bmix\b|\btoss\b|\bpeel\b|\bgrate\b|\bseason\b|\bdredge\b|\bcoat\b|\bdrain\b|خرد کنید|مخلوط کنید|پوست بگیرید|رنده|آماده/i },
];

/** Classify a recipe step into a valid guided-mode stage without overriding an existing tag. */
export function inferStepModeStage(
  step: Pick<StepBlock, "text_en" | "text_fa" | "mode_stage">,
  mode: GuidedMode,
  index: number,
  total: number,
): StepBlock["mode_stage"] | undefined {
  if (step.mode_stage) return step.mode_stage;
  const text = `${step.text_en ?? ""} ${step.text_fa ?? ""}`;

  const rules =
    mode === "bake" ? BAKE_RULES
      : mode === "brew" ? BREW_RULES
        : mode === "mix" ? MIX_RULES
          : COOK_RULES;

  for (const rule of rules) {
    if (rule.pattern.test(text)) return rule.stage;
  }

  if (mode === "bake") return index === 0 ? "mix" : index === total - 1 ? "cool" : "bake";
  if (mode === "brew") return index === 0 ? "bloom" : index === total - 1 ? "finish" : "pour";
  if (mode === "mix") return index === 0 ? "build" : index === total - 1 ? "garnish" : "stir";
  return index === total - 1 ? "serve" : index === 0 ? "prep" : "cook";
}

/** Enrich an ordered step list with missing Cook/Bake/Brew/Mix stages and inferred timers. */
export function enrichStepsForGuidedMode<T extends StepBlock>(
  steps: T[],
  verticalId: string,
): { steps: T[]; timersAdded: number; stagesAdded: number } {
  const mode = defaultGuidedMode(verticalId);
  let timersAdded = 0;
  let stagesAdded = 0;

  const enriched = steps.map((step, index) => {
    const next: T = { ...step };
    if (!next.mode_stage) {
      const stage = inferStepModeStage(next, mode, index, steps.length);
      if (stage) {
        next.mode_stage = stage;
        stagesAdded += 1;
      }
    }
    const timing = inferStepTiming(next);
    if (timing.timer_min !== undefined) {
      next.timer_min = timing.timer_min;
      timersAdded += 1;
    } else if (timing.duration_seconds !== undefined) {
      next.duration_seconds = timing.duration_seconds;
      timersAdded += 1;
    }
    return next;
  });

  return { steps: enriched, timersAdded, stagesAdded };
}
