export type ArticleTypeSlug =
  | "news"
  | "guide"
  | "sponsored"
  | "food-science"
  | "review"
  | "history"
  | "interview"
  | "video";

export type ArticleTypeIconKey =
  | "newspaper"
  | "graduation"
  | "megaphone"
  | "flask"
  | "star"
  | "book"
  | "mic"
  | "play";

export type ArticleTypeMeta = {
  slug: ArticleTypeSlug;
  nameFa: string;
  nameEn: string;
  shortFa: string;
  shortEn: string;
  badgeVariant: "solidBrand" | "mustard" | "ink" | "outline";
  icon: ArticleTypeIconKey;
  searchSynonyms: string;
};

/**
 * Canonical article categories stored as tags in the `"article-type"` group.
 * Ordered by priority when resolving the primary category badge for an article.
 */
export const ARTICLE_TYPES: readonly ArticleTypeMeta[] = [
  {
    slug: "sponsored",
    nameFa: "تبلیغاتی و رپورتاژ",
    nameEn: "Sponsored",
    shortFa: "تبلیغاتی",
    shortEn: "SPONSORED",
    badgeVariant: "ink",
    icon: "megaphone",
    searchSynonyms: "تبلیغاتی تبلیغات رپورتاژ اسپانسر آگهی sponsored advertorial",
  },
  {
    slug: "news",
    nameFa: "اخبار و تازه‌ها",
    nameEn: "News",
    shortFa: "اخبار",
    shortEn: "NEWS",
    badgeVariant: "solidBrand",
    icon: "newspaper",
    searchSynonyms: "اخبار خبر تازه news",
  },
  {
    slug: "guide",
    nameFa: "آموزشی و راهنما",
    nameEn: "Tutorial & Guide",
    shortFa: "آموزشی",
    shortEn: "GUIDE",
    badgeVariant: "mustard",
    icon: "graduation",
    searchSynonyms: "آموزشی آموزش راهنما tutorial guide",
  },
  {
    slug: "video",
    nameFa: "ویدیو",
    nameEn: "Video",
    shortFa: "ویدیو",
    shortEn: "VIDEO",
    badgeVariant: "mustard",
    icon: "play",
    searchSynonyms: "ویدیو فیلم یوتیوب اینستاگرام آپارات video youtube instagram aparat",
  },
  {
    slug: "food-science",
    nameFa: "علم غذا",
    nameEn: "Food Science",
    shortFa: "علم غذا",
    shortEn: "SCIENCE",
    badgeVariant: "outline",
    icon: "flask",
    searchSynonyms: "علم غذا شیمی آزمایش science",
  },
  {
    slug: "review",
    nameFa: "بررسی و نقد",
    nameEn: "Review",
    shortFa: "بررسی",
    shortEn: "REVIEW",
    badgeVariant: "outline",
    icon: "star",
    searchSynonyms: "بررسی نقد تست مقایسه review",
  },
  {
    slug: "history",
    nameFa: "تاریخ و فرهنگ",
    nameEn: "History",
    shortFa: "تاریخ",
    shortEn: "HISTORY",
    badgeVariant: "outline",
    icon: "book",
    searchSynonyms: "تاریخ فرهنگ پیشینه history",
  },
  {
    slug: "interview",
    nameFa: "گفت‌وگو",
    nameEn: "Interview",
    shortFa: "گفت‌وگو",
    shortEn: "INTERVIEW",
    badgeVariant: "outline",
    icon: "mic",
    searchSynonyms: "گفت‌وگو مصاحبه سرآشپز interview",
  },
] as const;

const BY_SLUG = new Map<string, ArticleTypeMeta>(
  ARTICLE_TYPES.map((item) => [item.slug, item]),
);

export function getArticleTypeMeta(slug: string | null | undefined): ArticleTypeMeta | undefined {
  if (!slug) return undefined;
  return BY_SLUG.get(slug.trim());
}

/**
 * Returns the highest-priority article-type category assigned to an article's tags.
 */
export function resolvePrimaryArticleType(
  tags: readonly string[],
): ArticleTypeMeta | undefined {
  const tagSet = new Set(tags);
  for (const meta of ARTICLE_TYPES) {
    if (tagSet.has(meta.slug)) return meta;
  }
  return undefined;
}

/**
 * Returns search synonyms for every article-type tag present on an article.
 */
export function articleTypeSearchText(tags: readonly string[]): string {
  const parts: string[] = [];
  for (const slug of new Set(tags)) {
    const meta = BY_SLUG.get(slug);
    if (meta) parts.push(meta.searchSynonyms);
  }
  return parts.join(" ");
}
