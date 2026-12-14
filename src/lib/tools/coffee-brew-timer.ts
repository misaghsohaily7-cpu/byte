export interface BrewTimerStage {
  durationSeconds: number;
  nameFa: string;
  nameEn: string;
  instructionFa: string;
  instructionEn: string;
}

export interface BrewTimerPreset {
  key: "v60" | "french-press";
  nameFa: string;
  nameEn: string;
  coffeeG: number;
  waterG: number;
  temperatureC: number;
  sourceUrl: string;
  stages: BrewTimerStage[];
}

/**
 * Hario's published V60 starting recipe and BYTE's existing 4-minute press
 * preset. V60 pour intervals are a practical timing guide, not a universal
 * extraction standard; grind and drawdown vary by coffee and brewer.
 */
export const BREW_TIMER_PRESETS: BrewTimerPreset[] = [
  {
    key: "v60",
    nameFa: "V60 پوراور",
    nameEn: "V60 Pour-over",
    coffeeG: 15,
    waterG: 250,
    temperatureC: 93,
    sourceUrl: "https://www.hario.co.uk/pages/brew-guides-v60-expert",
    stages: [
      { durationSeconds: 30, nameFa: "بلوم", nameEn: "Bloom", instructionFa: "تا ۴۵ گرم آب بریزید تا همهٔ قهوه خیس شود.", instructionEn: "Pour to 45 g to evenly wet the grounds." },
      { durationSeconds: 35, nameFa: "ریزش اول", nameEn: "First pour", instructionFa: "آرام و دورانی تا وزن کل ۱۵۰ گرم آب بریزید.", instructionEn: "Pour slowly in circles until the scale reads 150 g." },
      { durationSeconds: 35, nameFa: "ریزش نهایی", nameEn: "Final pour", instructionFa: "تا وزن کل ۲۵۰ گرم آب ادامه دهید.", instructionEn: "Continue pouring until the scale reads 250 g." },
      { durationSeconds: 65, nameFa: "چکه و پایان", nameEn: "Drawdown", instructionFa: "اجازه دهید آب از بستر قهوه عبور کند؛ زمان کل حدود ۲ دقیقه و ۴۵ ثانیه است.", instructionEn: "Let the bed drain; aim for about 2 minutes 45 seconds total." },
    ],
  },
  {
    key: "french-press",
    nameFa: "فرنچ‌پرس",
    nameEn: "French press",
    coffeeG: 30,
    waterG: 450,
    temperatureC: 96,
    sourceUrl: "https://bodumuk.com/brew-guide/",
    stages: [
      { durationSeconds: 240, nameFa: "عصاره‌گیری", nameEn: "Steep", instructionFa: "آب را اضافه کنید و ۴ دقیقه صبر کنید؛ سپس پیستون را آرام پایین دهید.", instructionEn: "Add water and steep for 4 minutes, then press the plunger slowly." },
    ],
  },
];

export function brewTimerDuration(preset: BrewTimerPreset): number {
  return preset.stages.reduce((sum, stage) => sum + stage.durationSeconds, 0);
}

export function brewTimerStageAt(preset: BrewTimerPreset, elapsedSeconds: number): number {
  let cursor = 0;
  for (let index = 0; index < preset.stages.length; index += 1) {
    cursor += preset.stages[index].durationSeconds;
    if (elapsedSeconds < cursor) return index;
  }
  return preset.stages.length - 1;
}
