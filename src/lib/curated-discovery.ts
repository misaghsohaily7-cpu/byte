import type { Tag } from "@/data/types";
import { FALLBACK_FOOD_IMAGES, OCCASION_FALLBACK_IMAGES } from "@/lib/fallback-food-image";
import type { AnnouncementTone, OccasionSpotlightConfig } from "@/lib/site-config";

export interface CuratedOccasionPreset {
  slug: string;
  fa: string;
  en: string;
  subFa: string;
  subEn: string;
  image: string;
  color: string;
  kind: "celebration" | "everyday";
}

export interface CuratedCuisinePreset {
  slug: string;
  fa: string;
  en: string;
  region: "middle-east" | "europe" | "asia" | "americas" | "mediterranean";
}

/**
 * Rich bilingual occasions catalog (22 `occasion` tags + 4 `meal-time` tags).
 * Every fallback image references an existing local file in `/img/`.
 */
export const CURATED_OCCASIONS: readonly CuratedOccasionPreset[] = [
  // Celebrations & Holidays
  {
    slug: "nowruz",
    fa: "عید نوروز",
    en: "Nowruz",
    subFa: "سفره هفت‌سین، سبزی‌پلو و شیرینی عید",
    subEn: "Persian New Year spreads & sweets",
    image: OCCASION_FALLBACK_IMAGES.banquet,
    color: "health",
    kind: "celebration",
  },
  {
    slug: "eid",
    fa: "عید و اعیاد",
    en: "Eid & Festive",
    subFa: "غذاهای مجلسی، برنج‌های معطر و دسر عید",
    subEn: "Festive feasts, pilafs & desserts",
    image: OCCASION_FALLBACK_IMAGES.banquet,
    color: "mustard",
    kind: "celebration",
  },
  {
    slug: "yalda",
    fa: "شب یلدا",
    en: "Yalda Night",
    subFa: "انار، کدو حلوایی و شیرینی‌های شب چله",
    subEn: "Pomegranate, squash & winter solstice treats",
    image: FALLBACK_FOOD_IMAGES.pastry,
    color: "brand",
    kind: "celebration",
  },
  {
    slug: "ramadan",
    fa: "رمضان و افطار",
    en: "Ramadan & Iftar",
    subFa: "آش، سوپ، خرما و سفره‌های افطار و سحری",
    subEn: "Soups, stews, dates & Iftar classics",
    image: FALLBACK_FOOD_IMAGES.cooking,
    color: "olive",
    kind: "celebration",
  },
  {
    slug: "chaharshanbe-suri",
    fa: "چهارشنبه‌سوری",
    en: "Chaharshanbe Suri",
    subFa: "آش رشته، آجیل و خوراکی‌های دورهمی شب آخر سال",
    subEn: "Aash, spiced snacks & warm bowls",
    image: FALLBACK_FOOD_IMAGES.cooking,
    color: "brand",
    kind: "celebration",
  },
  {
    slug: "sizdah-bedar",
    fa: "سیزده‌بدر",
    en: "Sizdah Bedar",
    subFa: "کباب، ساندویچ و خوراکی‌های مناسب طبیعت‌گردی",
    subEn: "Outdoor grills & picnic classics",
    image: OCCASION_FALLBACK_IMAGES.picnic,
    color: "health",
    kind: "celebration",
  },
  {
    slug: "christmas",
    fa: "کریسمس",
    en: "Christmas",
    subFa: "کوکی زنجبیلی، رُست زمستانی و نوشیدنی گرم",
    subEn: "Gingerbread, winter roasts & holiday bakes",
    image: FALLBACK_FOOD_IMAGES.pastry,
    color: "brand",
    kind: "celebration",
  },
  {
    slug: "new-year",
    fa: "سال نو میلادی",
    en: "New Year's Eve",
    subFa: "فینگرفود، دسر و منوی جشن شب سال نو",
    subEn: "Party bites, celebratory mains & desserts",
    image: OCCASION_FALLBACK_IMAGES.banquet,
    color: "mustard",
    kind: "celebration",
  },
  {
    slug: "valentine",
    fa: "ولنتاین",
    en: "Valentine's Day",
    subFa: "دسر شکلاتی، شام عاشقانه و قهوه‌های ویژه",
    subEn: "Chocolate bakes & romantic dinners",
    image: FALLBACK_FOOD_IMAGES.pastry,
    color: "brand",
    kind: "celebration",
  },
  {
    slug: "halloween",
    fa: "هالووین",
    en: "Halloween",
    subFa: "پاییز با کدو حلوایی، ادویه گرم و کیک تم‌دار",
    subEn: "Pumpkin spice, autumn bakes & spooky treats",
    image: FALLBACK_FOOD_IMAGES.bakery,
    color: "cooking",
    kind: "celebration",
  },
  {
    slug: "thanksgiving",
    fa: "شکرگزاری",
    en: "Thanksgiving",
    subFa: "خوراک‌های برشته پاییزی، پای و نان‌های میز شام",
    subEn: "Roasts, autumn sides & harvest pies",
    image: OCCASION_FALLBACK_IMAGES.banquet,
    color: "crust",
    kind: "celebration",
  },
  {
    slug: "birthday",
    fa: "تولد و جشن",
    en: "Birthday & Party",
    subFa: "کیک تولد، اسنک‌های مهمانی و نوشیدنی",
    subEn: "Celebration cakes, finger food & drinks",
    image: FALLBACK_FOOD_IMAGES.pastry,
    color: "mustard",
    kind: "celebration",
  },

  // Everyday & Social Dining
  {
    slug: "breakfast",
    fa: "صبحانه",
    en: "Breakfast",
    subFa: "شروع پرانرژی روز",
    subEn: "Bright morning plates",
    image: OCCASION_FALLBACK_IMAGES.breakfast,
    color: "mustard",
    kind: "everyday",
  },
  {
    slug: "brunch",
    fa: "برانچ آخر هفته",
    en: "Weekend Brunch",
    subFa: "تست، پنکیک، تخم‌مرغ و قهوه دمی",
    subEn: "Toasts, pancakes, eggs & pour-over",
    image: OCCASION_FALLBACK_IMAGES.breakfast,
    color: "mustard",
    kind: "everyday",
  },
  {
    slug: "weeknight",
    fa: "شام سریع",
    en: "Weeknight Dinner",
    subFa: "کم‌زمان و خوش‌طعم",
    subEn: "Fast everyday dinners",
    image: OCCASION_FALLBACK_IMAGES.weeknight,
    color: "cooking",
    kind: "everyday",
  },
  {
    slug: "dinner",
    fa: "شام",
    en: "Dinner",
    subFa: "وعده‌های کامل و گرم برای شب",
    subEn: "Satisfying evening meals",
    image: OCCASION_FALLBACK_IMAGES.weeknight,
    color: "cooking",
    kind: "everyday",
  },
  {
    slug: "lunch",
    fa: "ناهار",
    en: "Lunch",
    subFa: "غذاهای مقوی و خوش‌طعم میانهٔ روز",
    subEn: "Balanced midday plates",
    image: FALLBACK_FOOD_IMAGES.cooking,
    color: "cooking",
    kind: "everyday",
  },
  {
    slug: "banquet",
    fa: "مهمانی و دورهمی",
    en: "Hosting & Banquet",
    subFa: "سفره‌های مجلسی",
    subEn: "Crowd-pleasing spreads",
    image: OCCASION_FALLBACK_IMAGES.banquet,
    color: "brand",
    kind: "everyday",
  },
  {
    slug: "date-night",
    fa: "شام دونفره",
    en: "Date Night",
    subFa: "پاستا، استیک و دسرهای دو نفره",
    subEn: "Restaurant-worthy plates for two",
    image: OCCASION_FALLBACK_IMAGES.banquet,
    color: "brand",
    kind: "everyday",
  },
  {
    slug: "picnic",
    fa: "پیک‌نیک و بیرون‌بر",
    en: "Picnic & On-the-Go",
    subFa: "خوراکی‌های خوش‌سفر",
    subEn: "Portable bites",
    image: OCCASION_FALLBACK_IMAGES.picnic,
    color: "crust",
    kind: "everyday",
  },
  {
    slug: "snack",
    fa: "میان‌وعده و عصرانه",
    en: "Snacks & Treats",
    subFa: "لقمه و شیرینی سبک",
    subEn: "Light afternoon bites",
    image: OCCASION_FALLBACK_IMAGES.snack,
    color: "olive",
    kind: "everyday",
  },
  {
    slug: "afternoon-tea",
    fa: "عصرانه و چای",
    en: "Afternoon Tea",
    subFa: "کیک عصرانه، بیسکویت، چای و قهوه",
    subEn: "Tea cakes, biscuits & warm brews",
    image: FALLBACK_FOOD_IMAGES.coffee,
    color: "coffee",
    kind: "everyday",
  },
  {
    slug: "post-workout",
    fa: "پس از تمرین",
    en: "Post-Workout",
    subFa: "پرپروتئین و مقوی",
    subEn: "High-protein recovery",
    image: OCCASION_FALLBACK_IMAGES["post-workout"],
    color: "health",
    kind: "everyday",
  },
  {
    slug: "bbq",
    fa: "باربیکیو و کباب",
    en: "BBQ & Grill",
    subFa: "گریل، مرینیت، نان داغ و سالاد همراه",
    subEn: "Charcoal grills, marinades & sides",
    image: FALLBACK_FOOD_IMAGES.cooking,
    color: "brand",
    kind: "everyday",
  },
  {
    slug: "rainy-day",
    fa: "روز بارانی و غذای گرم",
    en: "Comfort & Rainy Day",
    subFa: "سوپ، خوراک جاافتاده و نان تازه از فر",
    subEn: "Soups, stews & warm oven bakes",
    image: FALLBACK_FOOD_IMAGES.bakery,
    color: "crust",
    kind: "everyday",
  },
  {
    slug: "lunchbox",
    fa: "ناهار کاری و مدرسه",
    en: "Lunchbox & Meal Prep",
    subFa: "غذاهای ماندگار، سالم و راحت برای بسته‌بندی",
    subEn: "Packable & prep-friendly dishes",
    image: OCCASION_FALLBACK_IMAGES["post-workout"],
    color: "health",
    kind: "everyday",
  },
];

export const CURATED_CUISINES: readonly CuratedCuisinePreset[] = [
  { slug: "iranian", fa: "ایرانی", en: "Iranian", region: "middle-east" },
  { slug: "italian", fa: "ایتالیایی", en: "Italian", region: "europe" },
  { slug: "neapolitan", fa: "ناپلی", en: "Neapolitan", region: "europe" },
  { slug: "french", fa: "فرانسوی", en: "French", region: "europe" },
  { slug: "turkish", fa: "ترکی", en: "Turkish", region: "middle-east" },
  { slug: "lebanese", fa: "لبنانی", en: "Lebanese", region: "middle-east" },
  { slug: "levantine", fa: "شامی", en: "Levantine", region: "middle-east" },
  { slug: "arabic", fa: "عربی", en: "Arabic", region: "middle-east" },
  { slug: "middle-eastern", fa: "خاورمیانه‌ای", en: "Middle Eastern", region: "middle-east" },
  { slug: "mexican", fa: "مکزیکی", en: "Mexican", region: "americas" },
  { slug: "japanese", fa: "ژاپنی", en: "Japanese", region: "asia" },
  { slug: "korean", fa: "کره‌ای", en: "Korean", region: "asia" },
  { slug: "chinese", fa: "چینی", en: "Chinese", region: "asia" },
  { slug: "thai", fa: "تایلندی", en: "Thai", region: "asia" },
  { slug: "vietnamese", fa: "ویتنامی", en: "Vietnamese", region: "asia" },
  { slug: "indian", fa: "هندی", en: "Indian", region: "asia" },
  { slug: "mediterranean", fa: "مدیترانه‌ای", en: "Mediterranean", region: "mediterranean" },
  { slug: "greek", fa: "یونانی", en: "Greek", region: "mediterranean" },
  { slug: "spanish", fa: "اسپانیایی", en: "Spanish", region: "mediterranean" },
  { slug: "moroccan", fa: "مراکشی", en: "Moroccan", region: "mediterranean" },
  { slug: "georgian", fa: "گرجی", en: "Georgian", region: "middle-east" },
  { slug: "afghan", fa: "افغانی", en: "Afghan", region: "middle-east" },
  { slug: "azerbaijani", fa: "آذربایجانی", en: "Azerbaijani", region: "middle-east" },
  { slug: "armenian", fa: "ارمنی", en: "Armenian", region: "middle-east" },
  { slug: "american", fa: "آمریکایی", en: "American", region: "americas" },
  { slug: "brazilian", fa: "برزیلی", en: "Brazilian", region: "americas" },
  { slug: "german", fa: "آلمانی", en: "German", region: "europe" },
  { slug: "british", fa: "بریتانیایی", en: "British", region: "europe" },
  { slug: "russian", fa: "روسی", en: "Russian", region: "europe" },
];

export const DEFAULT_HOME_OCCASION_SLUGS = [
  "breakfast",
  "weeknight",
  "banquet",
  "picnic",
  "snack",
  "post-workout",
] as const;

export const DEFAULT_MENU_OCCASION_SLUGS = [
  "nowruz",
  "yalda",
  "ramadan",
  "christmas",
  "eid",
  "valentine",
  "birthday",
  "weeknight",
  "breakfast",
  "brunch",
  "banquet",
  "picnic",
  "bbq",
  "post-workout",
] as const;

export const DEFAULT_MENU_CUISINE_SLUGS = [
  "iranian",
  "italian",
  "neapolitan",
  "french",
  "turkish",
  "lebanese",
  "mexican",
  "japanese",
  "korean",
  "chinese",
  "thai",
  "indian",
  "greek",
  "spanish",
  "american",
  "mediterranean",
] as const;

const OCCASION_PRESET_BY_SLUG = new Map(CURATED_OCCASIONS.map((item) => [item.slug, item]));
const CUISINE_PRESET_BY_SLUG = new Map(CURATED_CUISINES.map((item) => [item.slug, item]));

export interface ResolvedOccasionSpotlight<TRecipe> {
  tagSlug: string;
  tagNameFa: string;
  tagNameEn: string;
  titleFa: string;
  titleEn: string;
  subtitleFa: string;
  subtitleEn: string;
  badgeFa: string;
  badgeEn: string;
  tone: AnnouncementTone;
  href: string;
  totalMatched: number;
  recipes: TRecipe[];
}

export function resolveOccasionSpotlight<TRecipe extends { tags?: string[] }>({
  spotlight,
  recipes,
  tags = [],
}: {
  spotlight?: OccasionSpotlightConfig | null;
  recipes: readonly TRecipe[];
  tags?: readonly Pick<Tag, "slug" | "name_fa" | "name_en">[];
}): ResolvedOccasionSpotlight<TRecipe> | null {
  if (!spotlight?.enabled) return null;
  const tagSlug = spotlight.tagSlug.trim().toLowerCase();
  if (!tagSlug) return null;

  const dbTag = tags.find((tag) => tag.slug.toLowerCase() === tagSlug);
  const preset = OCCASION_PRESET_BY_SLUG.get(tagSlug);

  const tagNameFa = dbTag?.name_fa?.trim() || preset?.fa || tagSlug;
  const tagNameEn = dbTag?.name_en?.trim() || preset?.en || tagSlug;

  const matched = recipes.filter((recipe) =>
    (recipe.tags ?? []).some((slug) => slug.toLowerCase() === tagSlug),
  );
  const maxItems = Math.max(2, Math.min(12, spotlight.maxItems || 6));

  return {
    tagSlug,
    tagNameFa,
    tagNameEn,
    titleFa: spotlight.titleFa.trim() || `دستورهای ${tagNameFa}`,
    titleEn: spotlight.titleEn.trim() || `${tagNameEn} Recipes`,
    subtitleFa: spotlight.subtitleFa.trim() || preset?.subFa || "",
    subtitleEn: spotlight.subtitleEn.trim() || preset?.subEn || "",
    badgeFa: spotlight.badgeFa.trim() || "مناسبت ویژه",
    badgeEn: spotlight.badgeEn.trim() || "Featured Occasion",
    tone: spotlight.tone ?? "brand",
    href: `/recipes?tagGroup=occasion&tag=${encodeURIComponent(tagSlug)}`,
    totalMatched: matched.length,
    recipes: matched.slice(0, maxItems),
  };
}

export interface HomeOccasionCard {
  slug: string;
  fa: string;
  en: string;
  subFa: string;
  subEn: string;
  image: string;
  color: string;
}

export function resolveHomeOccasionCards({
  selectedSlugs,
  tags = [],
}: {
  selectedSlugs?: readonly string[] | null;
  tags?: readonly Pick<Tag, "slug" | "name_fa" | "name_en">[];
} = {}): HomeOccasionCard[] {
  const tagsBySlug = new Map(tags.map((tag) => [tag.slug.toLowerCase(), tag]));
  const rawSlugs =
    selectedSlugs && selectedSlugs.length > 0 ? selectedSlugs : DEFAULT_HOME_OCCASION_SLUGS;

  const seen = new Set<string>();
  const cards: HomeOccasionCard[] = [];

  for (const raw of rawSlugs) {
    const slug = raw.trim().toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);

    const dbTag = tagsBySlug.get(slug);
    const preset = OCCASION_PRESET_BY_SLUG.get(slug);

    cards.push({
      slug,
      fa: dbTag?.name_fa?.trim() || preset?.fa || slug,
      en: dbTag?.name_en?.trim() || preset?.en || slug,
      subFa: preset?.subFa || "دستورهای برگزیده این مناسبت",
      subEn: preset?.subEn || "Curated dishes for this occasion",
      image: preset?.image || OCCASION_FALLBACK_IMAGES.banquet,
      color: preset?.color || "brand",
    });
  }

  return cards;
}

export interface DiscoveryMenuEntry {
  slug: string;
  fa: string;
  en: string;
}

export function resolveDiscoveryMenuEntries({
  kind,
  configuredSlugs,
  dbTags = [],
}: {
  kind: "occasion" | "heritage";
  configuredSlugs?: readonly string[] | null;
  dbTags?: readonly Pick<Tag, "slug" | "name_fa" | "name_en">[];
}): DiscoveryMenuEntry[] {
  const tagsBySlug = new Map(dbTags.map((tag) => [tag.slug.toLowerCase(), tag]));
  const defaults =
    kind === "occasion" ? DEFAULT_MENU_OCCASION_SLUGS : DEFAULT_MENU_CUISINE_SLUGS;
  const rawSlugs =
    configuredSlugs && configuredSlugs.length > 0 ? configuredSlugs : defaults;

  const seen = new Set<string>();
  const out: DiscoveryMenuEntry[] = [];

  for (const raw of rawSlugs) {
    const slug = raw.trim().toLowerCase();
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);

    const dbTag = tagsBySlug.get(slug);
    const preset =
      kind === "occasion"
        ? OCCASION_PRESET_BY_SLUG.get(slug)
        : CUISINE_PRESET_BY_SLUG.get(slug);

    out.push({
      slug,
      fa: dbTag?.name_fa?.trim() || preset?.fa || slug,
      en: dbTag?.name_en?.trim() || preset?.en || slug,
    });
  }

  return out;
}
