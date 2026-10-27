/**
 * A.1 — coffee brew presets for the ratio calculator (pure data, no DB).
 * Each method carries its own recommended ratio window. The interactive
 * control has a wider range so the recommendation guides without trapping
 * the user.
 */

export interface BilingualText {
  fa: string;
  en: string;
}

export interface BrewMethod {
  key: string;
  name: BilingualText;
  /** [min, max] brew ratio (1 : n) */
  ratioRange: [number, number];
  /** water temperature in °C */
  temp: number;
  /** brew time, mono string (EN digits, language-neutral) */
  timeRange: string;
  /** one-sentence brewing guide */
  description: BilingualText;
  /** UX1 — optional related recipe slug (RecipeJump card); unset = hidden */
  recipeSlug?: string;
  /** UX1 — override titles for the jump card (default: the method's own name) */
  recipeTitleFa?: string;
  recipeTitleEn?: string;
}

export const BREW_METHODS: BrewMethod[] = [
  {
    key: "pour_over",
    name: { fa: "V60 پور اور", en: "V60 Pour Over" },
    ratioRange: [15, 17],
    temp: 93,
    timeRange: "2:30-3:30",
    description: {
      fa: "با ریزش آرام و دایره‌ای، ۱۵ تا ۱۷ برابر آب به قهوه؛ بدنه‌ی روشن و اسیدیتی شفاف می‌دهد.",
      en: "Slow circular pours at 15–17× water to coffee give a light body and a transparent acidity.",
    },
  },
  {
    key: "french_press",
    name: { fa: "فرنچ پرس", en: "French Press" },
    ratioRange: [15, 16],
    temp: 96,
    timeRange: "4:00",
    description: {
      fa: "خیساندن کامل چهار دقیقه‌ای و فشار آرام پیستون؛ بدنه‌ی سنگین و روغن‌های کامل قهوه.",
      en: "A full four-minute steep then a slow plunge keeps the heavy body and the coffee's oils.",
    },
  },
  {
    key: "espresso",
    name: { fa: "اسپرسو", en: "Espresso" },
    ratioRange: [2, 2.5],
    temp: 93,
    timeRange: "25-30s",
    description: {
      fa: "نسبت وزن قهوهٔ خشک به وزن اسپرسوی خروجی؛ مثلاً ۱۸ گرم قهوه برای ۳۶ گرم نوشیدنی، در حدود ۲۵ تا ۳۰ ثانیه.",
      en: "Dry coffee dose to espresso beverage output by weight; for example, 18 g in and 36 g out in about 25–30 seconds.",
    },
  },
  {
    key: "aeropress",
    name: { fa: "ایروپرس", en: "AeroPress" },
    ratioRange: [12, 16],
    temp: 88,
    timeRange: "1:30-2:30",
    description: {
      fa: "فشار دستی و زمان کوتاه؛ پنجره‌ی ۱۲ تا ۱۶ اجازه می‌دهد غلظت را دقیق تنظیم کنید.",
      en: "Manual pressure and a short brew; the 12–16 window lets you dial strength precisely.",
    },
  },
  {
    key: "cold_brew",
    name: { fa: "کلد برو", en: "Cold Brew" },
    ratioRange: [8, 15],
    temp: 4,
    timeRange: "12-24h",
    description: {
      fa: "دم‌آوری سرد ۱۲ تا ۲۴ ساعته؛ اسیدیتی کم، شیرینی طبیعی و ماندگاری چند روزه در یخچال.",
      en: "A 12–24 h cold steep: low acidity, natural sweetness, and several days of fridge life.",
    },
  },
  {
    key: "moka",
    name: { fa: "موکا پات", en: "Moka Pot" },
    ratioRange: [10, 12],
    temp: 95,
    timeRange: "4-5 min",
    description: {
      fa: "بخار فشرده از پایین؛ ۱۰ تا ۱۲ برابر آب، غلیظ و نزدیک به اسپرسو با بدنه‌ی گرم.",
      en: "Steam pushed from below; 10–12× water gives a thick, espresso-adjacent cup with a warm body.",
    },
  },
  {
    key: "turkish",
    name: { fa: "قهوه ترک", en: "Turkish" },
    ratioRange: [10, 12],
    temp: 95,
    timeRange: "3-4 min",
    description: {
      fa: "آسیاب پودری و جوش آرام سه تا چهار دقیقه؛ کف پایدار و بدنه‌ی بسیار غلیظ.",
      en: "Powder-fine grind and a gentle 3–4 minute rise give a lasting foam and a very thick body.",
    },
  },
];

/** Default ratio = the middle of the method's window. */
export function defaultRatio(method: BrewMethod): number {
  const [min, max] = method.ratioRange;
  return Math.round(((min + max) / 2) * 10) / 10;
}

export interface RatioControlRange {
  min: number;
  max: number;
  step: number;
}

/**
 * Practical free-adjustment range for each brew family. Espresso ratios are
 * intentionally finer because small changes are meaningful there; other
 * methods share a broad range and half-step magnetic snapping.
 */
export function ratioControlRange(method: BrewMethod): RatioControlRange {
  return method.key === "espresso"
    ? { min: 1, max: 4, step: 0.1 }
    : { min: 1, max: 30, step: 0.5 };
}

/** Percent offsets for painting the recommended range on the slider track. */
export function recommendedRatioTrackRange(
  method: BrewMethod,
  control = ratioControlRange(method),
): [number, number] {
  const [recommendedMin, recommendedMax] = method.ratioRange;
  const span = control.max - control.min;
  const toPercent = (value: number) =>
    Math.max(0, Math.min(100, ((value - control.min) / span) * 100));
  return [toPercent(recommendedMin), toPercent(recommendedMax)];
}

/** Snap an arbitrary value to the control's magnetic increment. */
export function snapRatioToStep(value: number, step: number): number {
  const decimals = step < 1 ? Math.max(0, `${step}`.split(".")[1]?.length ?? 0) : 0;
  const snapped = Math.round(value / step) * step;
  return Number(snapped.toFixed(decimals));
}

/** Mono ratio chip, e.g. ratio 15 → "1:15", ratio 2.5 → "1:2.5". */
export function ratioLabel(ratio: number): string {
  return `1:${Number.isInteger(ratio) ? ratio : ratio.toFixed(1)}`;
}
