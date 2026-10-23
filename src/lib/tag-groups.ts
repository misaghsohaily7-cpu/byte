/**
 * Curated BYTE tag groups. The value is stored on Tag.group and is consumed
 * by ingredient facets, recipe discovery, article filters, and SEO projection.
 * Keep labels bilingual because the admin registry is shared by both locales.
 */
export const TAG_GROUP_VALUES = [
  "allergen",
  "dietary",
  "heritage",
  "main-ingredient",
  "meal-time",
  "occasion",
  "season",
  "technique",
  "time",
  "difficulty",
  "hydration",
  "cost",
  "article-type",
  "topic",
] as const;

export type TagGroupValue = (typeof TAG_GROUP_VALUES)[number];

export const TAG_GROUPS: { value: TagGroupValue; nameFa: string; nameEn: string }[] = [
  { value: "allergen", nameFa: "حساسیت‌زا", nameEn: "Allergen" },
  { value: "dietary", nameFa: "رژیمی", nameEn: "Dietary" },
  { value: "heritage", nameFa: "فرهنگ و آشپزی", nameEn: "Cuisine" },
  { value: "main-ingredient", nameFa: "مادهٔ اصلی", nameEn: "Main ingredient" },
  { value: "meal-time", nameFa: "وعدهٔ غذایی", nameEn: "Meal time" },
  { value: "occasion", nameFa: "مناسبت و موقعیت", nameEn: "Occasion" },
  { value: "season", nameFa: "فصل", nameEn: "Season" },
  { value: "technique", nameFa: "روش و تکنیک", nameEn: "Technique" },
  { value: "time", nameFa: "زمان و آماده‌سازی", nameEn: "Time" },
  { value: "difficulty", nameFa: "سطح دشواری", nameEn: "Difficulty" },
  { value: "hydration", nameFa: "آب‌دهی خمیر", nameEn: "Hydration" },
  { value: "cost", nameFa: "هزینه", nameEn: "Cost" },
  { value: "article-type", nameFa: "نوع مقاله", nameEn: "Article type" },
  { value: "topic", nameFa: "موضوع", nameEn: "Topic" },
];

const tagGroupLabels = new Map<string, string>(
  TAG_GROUPS.map(({ value, nameFa, nameEn }) => [value, `${nameFa} · ${nameEn}`]),
);

export function tagGroupLabel(group: string | null | undefined): string {
  if (!group) return "بدون گروه · Unassigned";
  return tagGroupLabels.get(group) ?? `${group} · ${group}`;
}
