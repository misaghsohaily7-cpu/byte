import { describe, expect, it } from "vitest";
import { isPlaylistSchemaMissing, playlistWriteSchema, visiblePlaylistEntries } from "@/lib/playlists";

describe("content playlists", () => {
  it("accepts an ordered sequence that mixes recipe and article links", () => {
    const result = playlistWriteSchema.safeParse({
      slug: "bread-basics",
      titleFa: "مبانی نان",
      titleEn: "Bread basics",
      published: false,
      items: [
        { type: "article", contentId: "article-1" },
        { type: "recipe", contentId: "recipe-1" },
        { type: "article", contentId: "article-2" },
      ],
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.items.map((item) => `${item.type}:${item.contentId}`)).toEqual([
        "article:article-1",
        "recipe:recipe-1",
        "article:article-2",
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

  it("removes references to anything absent from the public content projection", () => {
    const entries = [
      { kind: "recipe" as const, slug: "public-recipe" },
      { kind: "recipe" as const, slug: "draft-recipe" },
      { kind: "article" as const, slug: "public-article" },
      { kind: "article" as const, slug: "draft-article" },
    ];

    expect(visiblePlaylistEntries(entries, new Set(["public-recipe"]), new Set(["public-article"]))).toEqual([
      { kind: "recipe", slug: "public-recipe" },
      { kind: "article", slug: "public-article" },
    ]);
  });

  it("recognizes only a missing playlist table for migration-safe public fallback", () => {
    expect(isPlaylistSchemaMissing({ code: "P2021", meta: { table: "public.ContentPlaylist" } })).toBe(true);
    expect(isPlaylistSchemaMissing({ code: "P2021", meta: { table: "public.Recipe" } })).toBe(false);
    expect(isPlaylistSchemaMissing({ code: "P1001" })).toBe(false);
  });
});
