import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  aggregate: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  upsert: vi.fn(),
  recipeFindFirst: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    recipeRating: {
      aggregate: harness.aggregate,
      findUnique: harness.findUnique,
      findFirst: harness.findFirst,
      upsert: harness.upsert,
    },
    recipe: {
      findFirst: harness.recipeFindFirst,
    },
  },
}));

import {
  getRecipeRatingSummary,
  recipeExistsForRating,
  upsertRecipeRating,
} from "./recipe-ratings";

describe("recipe-ratings repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("computes aggregate rating and returns viewer rating for variation and family scopes", async () => {
    harness.aggregate.mockResolvedValueOnce({ _avg: { stars: 4.6667 }, _count: { _all: 3 } });
    harness.findUnique.mockResolvedValueOnce({
      stars: 5,
      reviewNote: "فوق‌العاده",
      photoUrl: null,
    });

    const variationSummary = await getRecipeRatingSummary("barbari-bread", "classic", "user-1");
    expect(variationSummary).toEqual({
      average: 4.67,
      count: 3,
      userRating: { stars: 5, reviewNote: "فوق‌العاده", photoUrl: null },
    });

    // Family scope (no variationSlug) with 0 ratings
    harness.aggregate.mockResolvedValueOnce({ _avg: { stars: null }, _count: { _all: 0 } });
    const emptySummary = await getRecipeRatingSummary("barbari-bread");
    expect(emptySummary).toEqual({ average: 0, count: 0, userRating: null });
  });

  it("upserts valid ratings and rejects out-of-range stars, long notes, or unsafe photoUrl", async () => {
    harness.upsert.mockResolvedValueOnce({
      id: "rr-1",
      recipeSlug: "barbari-bread",
      variationSlug: "classic",
      stars: 5,
      reviewNote: "عالی بود",
      photoUrl: "https://cdn.byte.food/r.webp",
      updatedAt: new Date("2026-12-08T11:00:00.000Z"),
    });
    harness.aggregate.mockResolvedValueOnce({ _avg: { stars: 5 }, _count: { _all: 1 } });

    const res = await upsertRecipeRating("user-1", {
      recipeSlug: "barbari-bread",
      variationSlug: "classic",
      stars: 5,
      reviewNote: "  عالی بود  ",
      photoUrl: "https://cdn.byte.food/r.webp",
    });
    expect(res.rating.stars).toBe(5);
    expect(res.average).toBe(5);
    expect(res.count).toBe(1);

    await expect(
      upsertRecipeRating("user-1", {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        stars: 6,
      }),
    ).rejects.toThrow();

    await expect(
      upsertRecipeRating("user-1", {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        stars: 3.5,
      }),
    ).rejects.toThrow();

    await expect(
      upsertRecipeRating("user-1", {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        stars: 4,
        reviewNote: "a".repeat(501),
      }),
    ).rejects.toThrow();

    await expect(
      upsertRecipeRating("user-1", {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        stars: 4,
        photoUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow();
  });

  it("checks published recipe existence cleanly", async () => {
    harness.recipeFindFirst.mockResolvedValueOnce({ id: "rec-1" });
    expect(await recipeExistsForRating("barbari-bread")).toBe(true);
    harness.recipeFindFirst.mockResolvedValueOnce(null);
    expect(await recipeExistsForRating("missing")).toBe(false);
  });
});
