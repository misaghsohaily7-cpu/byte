import { describe, expect, it } from "vitest";
import canonicalTagGroups from "@/data/tag-groups.json";
import { TAG_GROUPS, TAG_GROUP_VALUES, tagGroupLabel } from "./tag-groups";

describe("BYTE tag taxonomy", () => {
  it("has one bilingual label for each supported semantic group", () => {
    expect(TAG_GROUPS.map((group) => group.value)).toEqual(TAG_GROUP_VALUES);
    expect(new Set(TAG_GROUP_VALUES).size).toBe(TAG_GROUP_VALUES.length);
    expect(TAG_GROUPS.every((group) => group.nameFa.trim() && group.nameEn.trim())).toBe(true);
  });

  it("keeps the product's facet and discovery groups explicit", () => {
    expect(TAG_GROUP_VALUES).toEqual(
      expect.arrayContaining([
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
        "article-type",
      ]),
    );
  });

  it("labels legacy ungrouped records without hiding unknown group values", () => {
    expect(tagGroupLabel(null)).toBe("بدون گروه · Unassigned");
    expect(tagGroupLabel("heritage")).toBe("فرهنگ و آشپزی · Cuisine");
    expect(tagGroupLabel("future-group")).toBe("future-group · future-group");
  });

  it("keeps the canonical bilingual tag registry complete and slug-unique", () => {
    const entries = Object.entries(canonicalTagGroups).flatMap(([group, tags]) =>
      tags.map(([slug, nameFa, nameEn]) => ({ group, slug, nameFa, nameEn })),
    );
    const slugs = entries.map(({ slug }) => slug);

    expect(entries.length).toBeGreaterThan(100);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(entries.every(({ group }) => TAG_GROUP_VALUES.includes(group as (typeof TAG_GROUP_VALUES)[number]))).toBe(true);
    expect(entries.every(({ slug, nameFa, nameEn }) => slug.trim() && nameFa.trim() && nameEn.trim())).toBe(true);
  });
});
