export const seasonalThemeIds = [
  "none",
  "nowruz",
  "yalda",
  "valentine",
  "christmas",
  "ramadan",
] as const;

export type SeasonalThemeId = (typeof seasonalThemeIds)[number];

export type SeasonalThemeMeta = {
  id: SeasonalThemeId;
  nameFa: string;
  nameEn: string;
  descFa: string;
  descEn: string;
  emoji: string;
  swatches: [string, string, string];
  defaultBannerFa: string;
  defaultBannerEn: string;
  cursorLabelFa: string;
  cursorLabelEn: string;
  particles: string[];
};

export const SEASONAL_THEMES: SeasonalThemeMeta[] = [
  {
    id: "none",
    nameFa: "پیش‌فرض بایت",
    nameEn: "Classic BYTE",
    descFa: "ظاهر اصیل کرم گرم و رنگ‌های اصلی بایت",
    descEn: "Signature warm cream and classic BYTE palette",
    emoji: "🥖",
    swatches: ["#c65d3e", "#f2b72e", "#f6f0e1"],
    defaultBannerFa: "",
    defaultBannerEn: "",
    cursorLabelFa: "بایت",
    cursorLabelEn: "BYTE",
    particles: [],
  },
  {
    id: "nowruz",
    nameFa: "نوروز و بهار ایرانی",
    nameEn: "Nowruz & Spring",
    descFa: "شکوفه‌های بهاری، سبز فیروزه‌ای و نشانگر شکوفه هنگام بارگذاری",
    descEn: "Spring blossoms, turquoise emerald & petal loader accent",
    emoji: "🌷",
    swatches: ["#14805e", "#f2b72e", "#f3f8f4"],
    defaultBannerFa: "نوروزتان پیروز! دستورهای ویژهٔ سفرهٔ عید و شیرینی‌های بهاری را ببینید.",
    defaultBannerEn: "Happy Nowruz! Explore spring table recipes and festive pastries.",
    cursorLabelFa: "بهار بایت",
    cursorLabelEn: "Spring",
    particles: ["🌷", "🌿", "✨"],
  },
  {
    id: "yalda",
    nameFa: "شب یلدا",
    nameEn: "Yalda Night",
    descFa: "دانه‌های انار، رنگ سرخ یلدایی و نشانگر اناری گرم",
    descEn: "Ruby pomegranate motif, hearth crimson & glowing accents",
    emoji: "🍉",
    swatches: ["#b8293d", "#f0a92d", "#fbf2ef"],
    defaultBannerFa: "یلداتان مبارک! مجموعه‌دستورهای اناری، دمنوش‌ها و دسرهای یلدایی آماده است.",
    defaultBannerEn: "Happy Yalda Night! Browse pomegranate desserts and warm infusions.",
    cursorLabelFa: "شب یلدا",
    cursorLabelEn: "Yalda",
    particles: ["🍉", "❤️", "✨"],
  },
  {
    id: "valentine",
    nameFa: "ولنتاین و عشق",
    nameEn: "Valentine's Day",
    descFa: "بارش قلب‌های رنگی و نشانگر قلبیِ تپنده هنگام جابه‌جایی صفحات",
    descEn: "Floating hearts, berry rose glaze & beating heart pointer",
    emoji: "🍫",
    swatches: ["#c92a54", "#e87ea1", "#fdf2f5"],
    defaultBannerFa: "ویژه‌نامهٔ شیرینی و شکلات دست‌ساز بایت برای روز عشق منتشر شد.",
    defaultBannerEn: "Discover handcrafted chocolate, pastry, and dessert notes for two.",
    cursorLabelFa: "ولنتاین",
    cursorLabelEn: "Love",
    particles: ["♥", "🍫", "✨"],
  },
  {
    id: "christmas",
    nameFa: "کریسمس و زمستان",
    nameEn: "Christmas & Winter",
    descFa: "دانه‌های برف کریستالی، کاج و نشانگر برف چرخان زمستانی",
    descEn: "Crisp snowflakes, evergreen pine & spinning frost pointer",
    emoji: "🎄",
    swatches: ["#1b6b46", "#c6372c", "#f4f7f3"],
    defaultBannerFa: "جشنوارهٔ زمستانی و نان‌های ادویه‌دار بایت با دستورهای کلاسیک کریسمس.",
    defaultBannerEn: "Winter bake-along: gingerbread, spiced loaves, and warm drinks.",
    cursorLabelFa: "زمستان",
    cursorLabelEn: "Winter",
    particles: ["❄️", "🎄", "✨"],
  },
  {
    id: "ramadan",
    nameFa: "رمضان و افطار",
    nameEn: "Ramadan & Iftar",
    descFa: "هلال طلایی، گره‌های هندسی لاجوردی و نشانگر هلال ماه",
    descEn: "Golden crescent, lapis starlight & lantern sway pointer",
    emoji: "🌙",
    swatches: ["#1f5c7a", "#dfa62a", "#f5f4ee"],
    defaultBannerFa: "پلی‌لیست ویژهٔ سحر و افطار: آش‌های اصیل، نان گرم و شربت‌های خانگی.",
    defaultBannerEn: "Curated Iftar & Suhoor recipes: warm flatbreads, soups, and syrups.",
    cursorLabelFa: "افطار بایت",
    cursorLabelEn: "Iftar",
    particles: ["🌙", "✨", "⭐"],
  },
];

export function getSeasonalThemeMeta(id: SeasonalThemeId): SeasonalThemeMeta {
  return SEASONAL_THEMES.find((t) => t.id === id) ?? SEASONAL_THEMES[0];
}
