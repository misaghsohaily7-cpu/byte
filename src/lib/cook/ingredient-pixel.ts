export type IngredientPixelId =
  | "flour"
  | "water"
  | "milk"
  | "butter"
  | "oil"
  | "egg"
  | "salt"
  | "sugar"
  | "yeast"
  | "spice"
  | "herb"
  | "onion"
  | "garlic"
  | "tomato"
  | "veg"
  | "meat"
  | "chicken"
  | "seafood"
  | "cheese"
  | "grain"
  | "coffee"
  | "cocoa"
  | "fruit"
  | "nut";

export const INGREDIENT_PIXEL_IDS: readonly IngredientPixelId[] = [
  "flour",
  "water",
  "milk",
  "butter",
  "oil",
  "egg",
  "salt",
  "sugar",
  "yeast",
  "spice",
  "herb",
  "onion",
  "garlic",
  "tomato",
  "veg",
  "meat",
  "chicken",
  "seafood",
  "cheese",
  "grain",
  "coffee",
  "cocoa",
  "fruit",
  "nut",
] as const;

function normalizeText(input: string): string {
  return input
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\u200c/g, " ")
    .toLowerCase();
}

const KEYWORD_RULES: Array<{ icon: IngredientPixelId; pattern: RegExp }> = [
  { icon: "garlic", pattern: /\bgarlic\b|سیر/i },
  { icon: "onion", pattern: /\bonion|\bshallot|\bscallion|\bleek\b|پیاز|موسیر|تره‌فرنگی|تره فرنگی/i },
  { icon: "tomato", pattern: /\btomato|passata|marinara|گوجه|رب\b/i },
  { icon: "egg", pattern: /\beggs?\b|\byolks?\b|\bwhites?\b|تخم\s*مرغ|زرده|سفیده/i },
  { icon: "chicken", pattern: /\bchicken|\bturkey|\bpoultry|\bduck\b|مرغ|جوجه|بوقلمون/i },
  { icon: "seafood", pattern: /\bfish\b|\bsalmon|\btuna|\bshrimp|\bprawn|\bseafood|\banchov/i },
  { icon: "seafood", pattern: /ماهی|میگو|سالمون|تن\s*ماهی/i },
  { icon: "meat", pattern: /\bbeef\b|\blamb\b|\bsteak\b|\bmeat\b|\bveal\b|\bmutton|\bbacon\b|\bsausage/i },
  { icon: "meat", pattern: /گوشت|استیک|راسته|چرخ‌کرده|چرخ کرده|سوسیس/i },
  { icon: "butter", pattern: /\bbutter\b|\bghee\b|\bmargarine\b|کره|روغن حیوانی/i },
  { icon: "oil", pattern: /\boil\b|\bolive\s*oil|\bvegetable\s*oil|\bsesame\s*oil|روغن/i },
  { icon: "cheese", pattern: /\bcheese\b|\bmozzarella|\bparmesan|\bcheddar|\bfeta\b|\bricotta|\bmascarpone|پنیر|موزارلا|پارمزان|فـتا/i },
  { icon: "milk", pattern: /\bmilk\b|\bcream\b|\byogurt\b|\bbuttermilk|\bkefir\b|شیر|خامه|ماست|دوغ|کشک/i },
  { icon: "coffee", pattern: /\bcoffee\b|\bespresso\b|\bmatcha\b|\btea\b|قهوه|اسپرسو|چای|نسکافه/i },
  { icon: "cocoa", pattern: /\bcocoa\b|\bchocolate\b|\bcacao\b|شکلات|کاکائو/i },
  { icon: "yeast", pattern: /\byeast\b|\bstarter\b|\blevain\b|\bbaking\s*powder|\bbaking\s*soda|\bsourdough/i },
  { icon: "yeast", pattern: /مخمر|خمیر\s*مایه|استارتر|بیکینگ|جوش\s*شیرین/i },
  { icon: "sugar", pattern: /\bsugar\b|\bhoney\b|\bsyrup\b|\bmolasses|\bcaramel|\bjaggery|شکر|قند|عسل|شیره|نبات/i },
  { icon: "salt", pattern: /\bsalt\b|\bsea\s*salt|\bkosher\s*salt|نمک/i },
  { icon: "veg", pattern: /\bcarrot|\bpotato|\bmushroom|\bspinach|\bbell\s*pepper|\bcucumber|\bcelery|\bzucchini|\beggplant|\bcabbage|\bveg/i },
  { icon: "veg", pattern: /هویج|سیب\s*زمینی|قارچ|اسفناج|فلفل\s*دلمه|کدو|بادمجان|خیار|کرفس|کلم/i },
  { icon: "herb", pattern: /\bbasil\b|\bparsley|\bcilantro|\bcoriander|\bmint\b|\bthyme\b|\brosemary|\boregano|\bdill\b|\bchive|\bherb/i },
  { icon: "herb", pattern: /ریحان|جعفری|گشنیز|نعنا|نعناع|رزماری|آویشن|شوید|سبزی|ترخون|مرزه/i },
  { icon: "spice", pattern: /\bpepper\b|\bsaffron|\bturmeric|\bcinnamon|\bcumin|\bpaprika|\bcardamom|\bginger|\bvanilla|\bnutmeg|\bspice/i },
  { icon: "spice", pattern: /فلفل|زردچوبه|زعفران|دارچین|زیره|هل\b|زنجبیل|وانیل|ادویه|سماق/i },
  { icon: "fruit", pattern: /\blemon|\blime\b|\borange|\bberry|\bapple\b|\bbanana|\bfruit|\bpomegranate|\braisin|\bdate\b|لیمو|پرتقال|سیب\b|توت|موز|انار|کشمش|خرما|زرشک|میوه/i },
  { icon: "nut", pattern: /\bwalnut|\bpistachio|\balmond|\bhazelnut|\bsesame|\bpeanut|\bcashew|\bnut\b|گردو|پسته|بادام|فندق|کنجد|مغز/i },
  { icon: "grain", pattern: /\brice\b|\bbarley|\boat|\bpasta\b|\bnoodle|\bquinoa|\bsemolina|\bcornmeal|\blentil|\bbean|\bchickpea/i },
  { icon: "grain", pattern: /برنج|جو\b|بلغور|پاستا|ماکارونی|رشته|نودل|عدس|لپه|نخود|لوبیا/i },
  { icon: "flour", pattern: /\bflour\b|\bstarch\b|\bgluten\b|آرد|نشاسته/i },
  { icon: "water", pattern: /\bwater\b|\bice\b|\bbroth\b|\bstock\b|\bvinegar\b|\bjuice\b|آب\b|یخ\b|سرکه|عصاره|استاک/i },
];

const TYPE_FALLBACK: Record<string, IngredientPixelId> = {
  flour: "flour",
  water: "water",
  salt: "salt",
  leaven: "yeast",
  fat: "butter",
  additive: "spice",
};

/** Resolve an ingredient's category into one of 24 shared 16×16 pixel sprites (0 DB bytes). */
export function resolveIngredientPixel(input: {
  id?: string;
  name_fa?: string;
  name_en?: string;
  type?: string | null;
}): IngredientPixelId {
  const haystack = normalizeText(`${input.name_fa ?? ""} ${input.name_en ?? ""} ${input.id ?? ""}`);
  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(haystack)) {
      return rule.icon;
    }
  }
  const typeKey = (input.type ?? "").trim().toLowerCase();
  if (typeKey && TYPE_FALLBACK[typeKey]) {
    return TYPE_FALLBACK[typeKey];
  }
  return "grain";
}

const TOKEN_STOPWORDS = new Set([
  // EN generic modifiers
  "fresh", "dried", "ground", "chopped", "minced", "sliced", "diced", "large", "small",
  "medium", "warm", "cold", "hot", "room", "temp", "extra", "virgin", "pure", "fine",
  "coarse", "unsalted", "salted", "whole", "skim", "white", "black", "brown", "sweet",
  "raw", "cooked", "boiled", "soft", "melted", "optional", "taste", "pinch", "tbsp",
  "tsp", "cup", "cups", "gram", "grams", "plus", "for", "and", "the", "with", "into",
  // FA generic modifiers & units
  "تازه", "خشک", "پودر", "خرد", "رنده", "نگینی", "بزرگ", "کوچک", "متوسط", "گرم", "داغ",
  "سرد", "ولرم", "مقداری", "کمی", "دلخواه", "سفید", "سیاه", "قرمز", "سبز", "زرد",
  "پخته", "خام", "نرم", "آب‌شده", "قاشق", "پیمانه", "لیوان", "عدد", "برای", "روی",
]);

function splitMeaningfulTokens(text: string): string[] {
  return normalizeText(text)
    .split(/[^a-z0-9\u0600-\u06ff]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !TOKEN_STOPWORDS.has(token));
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsWholeTerm(haystack: string, needle: string): boolean {
  if (!needle || needle.length < 3) return false;
  if (/^[a-z0-9\s]+$/i.test(needle)) {
    return new RegExp(`\\b${escapeRegExp(needle)}\\b`, "i").test(haystack);
  }
  // For Persian/Arabic: allow common plural/object suffixes (`ها`, `اش`, `تان`, `ی`) but avoid matching unrelated short substrings
  return new RegExp(`(^|[^\\u0600-\\u06ff])${escapeRegExp(needle)}(?:ها|های|ی|ش|ات)?(?=$|[^\\u0600-\\u06ff])`).test(
    haystack,
  );
}

export interface StepIngredientMatchInput {
  index: number;
  id: string;
  name_fa?: string;
  name_en?: string;
  type?: string | null;
}

/**
 * Automatically detect which ingredients from a recipe's formula appear in a step's
 * Persian or English instructions, sorted by relevance (max 6 rows).
 */
export function matchStepIngredients(
  step: { text_fa?: string; text_en?: string },
  rows: StepIngredientMatchInput[],
): number[] {
  const stepText = normalizeText(`${step.text_fa ?? ""} ${step.text_en ?? ""}`);
  if (!stepText.trim() || rows.length === 0) return [];

  const scored: Array<{ index: number; score: number }> = [];
  for (const row of rows) {
    let score = 0;
    const nameFa = normalizeText(row.name_fa ?? "").trim();
    const nameEn = normalizeText(row.name_en ?? "").trim();

    if (nameFa.length >= 3 && containsWholeTerm(stepText, nameFa)) {
      score += 12;
    }
    if (nameEn.length >= 3 && containsWholeTerm(stepText, nameEn)) {
      score += 12;
    }

    if (score === 0) {
      const tokens = [...splitMeaningfulTokens(nameFa), ...splitMeaningfulTokens(nameEn)];
      let hits = 0;
      for (const token of tokens) {
        if (containsWholeTerm(stepText, token)) {
          hits += 1;
        }
      }
      if (hits > 0) {
        score = Math.min(8, hits * 4);
      }
    }

    if (score > 0) {
      scored.push({ index: row.index, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, 6).map((item) => item.index);
}
