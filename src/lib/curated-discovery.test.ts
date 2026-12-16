import { describe, expect, it } from "vitest";
import {
  CURATED_CUISINES,
  CURATED_OCCASIONS,
  resolveDiscoveryMenuEntries,
  resolveHomeOccasionCards,
  resolveOccasionSpotlight,
} from "./curated-discovery";
import { DEFAULT_SITE_CONFIG } from "./site-config";

describe("curated-discovery helpers", () => {
  const sampleRecipes = [
    { slug: "gingerbread-cookies", tags: ["christmas", "winter"] },
    { slug: "roast-chicken", tags: ["christmas", "banquet"] },
    { slug: "sabzi-polo", tags: ["nowruz", "iranian"] },
    { slug: "yule-log", tags: ["Christmas"] },
  ];

  const sampleTags = [
    { slug: "christmas", name_fa: "جشن کریسمس", name_en: "Christmas Feast" },
    { slug: "custom-eid", name_fa: "عید اختصاصی", name_en: "Custom Eid" },
  ];

  it("returns null from resolveOccasionSpotlight when disabled or tagSlug is empty", () => {
    expect(
      resolveOccasionSpotlight({
        spotlight: DEFAULT_SITE_CONFIG.occasionSpotlight,
        recipes: sampleRecipes,
        tags: sampleTags,
      }),
    ).toBeNull();

    expect(
      resolveOccasionSpotlight({
        spotlight: { ...DEFAULT_SITE_CONFIG.occasionSpotlight, enabled: true, tagSlug: "   " },
        recipes: sampleRecipes,
        tags: sampleTags,
      }),
    ).toBeNull();
  });

  it("matches recipes case-insensitively, prefers DB tag names, honors custom title & maxItems", () => {
    const resolved = resolveOccasionSpotlight({
      spotlight: {
        ...DEFAULT_SITE_CONFIG.occasionSpotlight,
        enabled: true,
        tagSlug: "christmas",
        maxItems: 2,
        tone: "leaf",
      },
      recipes: sampleRecipes,
      tags: sampleTags,
    });

    expect(resolved).not.toBeNull();
    expect(resolved?.tagSlug).toBe("christmas");
    expect(resolved?.tagNameFa).toBe("جشن کریسمس");
    expect(resolved?.tagNameEn).toBe("Christmas Feast");
    expect(resolved?.titleFa).toBe("دستورهای جشن کریسمس");
    expect(resolved?.titleEn).toBe("Christmas Feast Recipes");
    expect(resolved?.totalMatched).toBe(3);
    expect(resolved?.recipes.map((r) => r.slug)).toEqual(["gingerbread-cookies", "roast-chicken"]);
    expect(resolved?.href).toBe("/recipes?tagGroup=occasion&tag=christmas");

    const customTitle = resolveOccasionSpotlight({
      spotlight: {
        ...DEFAULT_SITE_CONFIG.occasionSpotlight,
        enabled: true,
        tagSlug: "nowruz",
        titleFa: "سفره عید نوروز",
        titleEn: "Nowruz Table",
        maxItems: 6,
      },
      recipes: sampleRecipes,
      tags: sampleTags,
    });
    expect(customTitle?.titleFa).toBe("سفره عید نوروز");
    expect(customTitle?.recipes.map((r) => r.slug)).toEqual(["sabzi-polo"]);
  });

  it("returns 6 default home occasion cards or respects admin-picked slugs including custom DB tags", () => {
    const defaults = resolveHomeOccasionCards();
    expect(defaults).toHaveLength(6);

    const custom = resolveHomeOccasionCards({
      selectedSlugs: ["christmas", "custom-eid", "christmas"],
      tags: sampleTags,
    });
    expect(custom).toHaveLength(2);
    expect(custom[0]).toMatchObject({ slug: "christmas", fa: "جشن کریسمس" });
    expect(custom[1]).toMatchObject({ slug: "custom-eid", fa: "عید اختصاصی", en: "Custom Eid" });
  });

  it("expands curated occasions & cuisines and honors configured menu lists", () => {
    expect(CURATED_OCCASIONS.length).toBeGreaterThanOrEqual(22);
    expect(CURATED_CUISINES.length).toBeGreaterThanOrEqual(28);

    const defaultOccasions = resolveDiscoveryMenuEntries({ kind: "occasion" });
    expect(defaultOccasions.length).toBeGreaterThanOrEqual(12);
    expect(defaultOccasions.some((o) => o.slug === "christmas")).toBe(true);
    expect(defaultOccasions.some((o) => o.slug === "nowruz")).toBe(true);

    const defaultCuisines = resolveDiscoveryMenuEntries({ kind: "heritage" });
    expect(defaultCuisines.length).toBeGreaterThanOrEqual(14);
    expect(defaultCuisines.some((c) => c.slug === "lebanese")).toBe(true);

    const customCuisines = resolveDiscoveryMenuEntries({
      kind: "heritage",
      configuredSlugs: ["iranian", "georgian"],
      dbTags: [{ slug: "georgian", name_fa: "گرجی اصیل", name_en: "Authentic Georgian" }],
    });
    expect(customCuisines).toEqual([
      { slug: "iranian", fa: "ایرانی", en: "Iranian" },
      { slug: "georgian", fa: "گرجی اصیل", en: "Authentic Georgian" },
    ]);
  });
});
