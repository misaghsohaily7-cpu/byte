import { describe, expect, it } from "vitest";
import { isPlaylistSchemaMissing, placementIsActive, playlistPageIsVisibleAfterSchedule, playlistWriteSchema, visiblePlaylistEntries } from "@/lib/playlists";

describe("content playlists", () => {
  it("accepts an ordered sequence that mixes all supported content types", () => {
    const result = playlistWriteSchema.safeParse({
      slug: "bread-basics",
      titleFa: "مبانی نان",
      titleEn: "Bread basics",
      published: false,
      items: [
        { type: "article", contentId: "article-1" },
        { type: "recipe", contentId: "recipe-1" },
        { type: "article", contentId: "article-2" },
        { type: "product", contentId: "product-1" },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items.map((item) => `${item.type}:${item.contentId}`)).toEqual([
        "article:article-1",
        "recipe:recipe-1",
        "article:article-2",
        "product:product-1",
      ]);
    }
  });

  it("rejects duplicate entries so the sequence stays intentional", () => {
    const result = playlistWriteSchema.safeParse({
      slug: "bread-basics",
      titleFa: "مبانی نان",
      titleEn: "Bread basics",
      published: true,
      items: [
        { type: "recipe", contentId: "recipe-1" },
        { type: "recipe", contentId: "recipe-1" },
      ],
    });

    expect(result.success).toBe(false);
  });

  it("allows an empty draft but requires content before publishing", () => {
    const base = {
      slug: "bread-basics",
      titleFa: "مبانی نان",
      titleEn: "Bread basics",
      items: [],
    };

    expect(playlistWriteSchema.safeParse({ ...base, published: false }).success).toBe(true);
    expect(playlistWriteSchema.safeParse({ ...base, published: true }).success).toBe(false);
  });

  it("accepts pure product collections, bilingual fields, grouped layout, and placements", () => {
    const result = playlistWriteSchema.safeParse({
      slug: "halloween-pantry",
      titleFa: "محصولات هالووین",
      titleEn: "Halloween pantry",
      descriptionFa: "محصولات منتخب",
      descriptionEn: "A curated product selection",
      coverImage: "/uploads/halloween-cover.webp",
      coverAltFa: "چند محصول مناسب هالووین",
      coverAltEn: "Halloween product selection",
      kind: "product",
      layout: "grouped",
      published: true,
      items: [{ type: "product", contentId: "product-1" }],
      placements: [
        { slot: "home", position: 3, enabled: true },
        { slot: "vertical", verticalId: "cooking", position: 1, enabled: true },
      ],
    });
    expect(result.success).toBe(true);
  });

  it("rejects wrong-type, duplicate, and malformed scheduled placements", () => {
    const base = { slug: "only-recipes", titleFa: "دستورها", titleEn: "Recipes", published: false };
    expect(playlistWriteSchema.safeParse({ ...base, kind: "recipe", items: [{ type: "product", contentId: "p1" }] }).success).toBe(false);
    expect(playlistWriteSchema.safeParse({ ...base, items: [{ type: "article", contentId: "a1" }, { type: "article", contentId: "a1" }] }).success).toBe(false);
    expect(playlistWriteSchema.safeParse({ ...base, items: [], placements: [{ slot: "vertical", position: 0 }] }).success).toBe(false);
    expect(playlistWriteSchema.safeParse({ ...base, items: [], placements: [
      { slot: "home", position: 0 }, { slot: "home", position: 1 },
    ] }).success).toBe(false);
    expect(playlistWriteSchema.safeParse({ ...base, items: [], placements: [
      { slot: "index", position: 0, startsAt: "2026-10-31T10:00:00.000Z", endsAt: "2026-10-31T09:00:00.000Z" },
    ] }).success).toBe(false);
  });

  it("removes references to anything absent from the public content projection", () => {
    const entries = [
      { kind: "recipe" as const, slug: "public-recipe" },
      { kind: "recipe" as const, slug: "draft-recipe" },
      { kind: "article" as const, slug: "public-article" },
      { kind: "article" as const, slug: "draft-article" },
      { kind: "product" as const, slug: "public-product" },
      { kind: "product" as const, slug: "draft-product" },
    ];

    expect(visiblePlaylistEntries(entries, new Set(["public-recipe"]), new Set(["public-article"]), new Set(["public-product"]))).toEqual([
      { kind: "recipe", slug: "public-recipe" },
      { kind: "article", slug: "public-article" },
      { kind: "product", slug: "public-product" },
    ]);
  });

  it("honors placement start and end times without leaking expired or future shelves", () => {
    const now = Date.parse("2026-10-30T12:00:00.000Z");
    expect(placementIsActive({ enabled: true, startsAt: "2026-10-30T11:00:00.000Z", endsAt: "2026-10-30T13:00:00.000Z" }, now)).toBe(true);
    expect(placementIsActive({ enabled: true, startsAt: "2026-10-30T13:00:00.000Z" }, now)).toBe(false);
    expect(placementIsActive({ enabled: true, endsAt: "2026-10-30T11:00:00.000Z" }, now)).toBe(false);
    expect(placementIsActive({ enabled: false }, now)).toBe(false);
  });

  it("keeps the standalone page only when configured after all placements end", () => {
    const now = Date.parse("2026-10-30T12:00:00.000Z");
    const ended = [{ enabled: true, endsAt: "2026-10-30T11:00:00.000Z" }];
    expect(playlistPageIsVisibleAfterSchedule(true, ended, now)).toBe(true);
    expect(playlistPageIsVisibleAfterSchedule(false, ended, now)).toBe(false);
    expect(playlistPageIsVisibleAfterSchedule(false, [{ enabled: true, endsAt: null }], now)).toBe(true);
    expect(playlistPageIsVisibleAfterSchedule(false, [], now)).toBe(true);
    expect(playlistPageIsVisibleAfterSchedule(false, [{ enabled: false, endsAt: "2026-10-30T11:00:00.000Z" }], now)).toBe(true);
  });

  it("recognizes only a missing playlist table for migration-safe public fallback", () => {
    expect(isPlaylistSchemaMissing({ code: "P2021", meta: { table: "public.ContentPlaylist" } })).toBe(true);
    expect(isPlaylistSchemaMissing({ code: "P2022", meta: { column: "ContentPlaylistPlacement.slot" } })).toBe(true);
    expect(isPlaylistSchemaMissing({ code: "P2021", meta: { table: "public.Recipe" } })).toBe(false);
    expect(isPlaylistSchemaMissing({ code: "P1001" })).toBe(false);
  });
});
