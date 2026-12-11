import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));
vi.mock("@/lib/auth", () => ({ authOptions: {} }));
vi.mock("@/lib/me-guard", () => ({ requireLiveMe: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ rateLimitAsync: vi.fn() }));
vi.mock("@/lib/repositories/users", () => ({
  getLiveUser: vi.fn(),
  sessionVersionMatches: vi.fn(),
}));
vi.mock("@/lib/repositories/cook-log", () => ({
  getRecipeCookCount: vi.fn(),
}));
vi.mock("@/lib/repositories/recipe-ratings", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/recipe-ratings")>(
    "@/lib/repositories/recipe-ratings",
  );
  return {
    ...actual,
    getRecipeRatingSummary: vi.fn(),
    recipeExistsForRating: vi.fn(),
    upsertRecipeRating: vi.fn(),
  };
});

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import { getRecipeCookCount } from "@/lib/repositories/cook-log";
import {
  getRecipeRatingSummary,
  recipeExistsForRating,
  upsertRecipeRating,
} from "@/lib/repositories/recipe-ratings";
import { GET, POST } from "./route";

describe("/api/recipes/[slug]/ratings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getServerSession).mockResolvedValue(null);
    vi.mocked(requireLiveMe).mockResolvedValue({ ok: true, userId: "user-1" } as never);
    vi.mocked(rateLimitAsync).mockResolvedValue(true);
    vi.mocked(recipeExistsForRating).mockResolvedValue(true);
    vi.mocked(getRecipeCookCount).mockResolvedValue(7);
  });

  it("GET returns public aggregate rating and cook count for guests", async () => {
    vi.mocked(getRecipeRatingSummary).mockResolvedValue({
      average: 4.5,
      count: 4,
      userRating: null,
    });

    const res = await GET(
      new Request("http://localhost/api/recipes/barbari-bread/ratings?variation=classic"),
      { params: Promise.resolve({ slug: "barbari-bread" }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      average: 4.5,
      count: 4,
      userRating: null,
      cookCount: 7,
    });
    expect(getRecipeRatingSummary).toHaveBeenCalledWith("barbari-bread", "classic", null);
  });

  it("GET includes viewer rating when signed in with valid live session", async () => {
    vi.mocked(getServerSession).mockResolvedValue({ user: { id: "user-1", sver: 2 } } as never);
    vi.mocked(getLiveUser).mockResolvedValue({ id: "user-1", sessionVersion: 2 } as never);
    vi.mocked(sessionVersionMatches).mockReturnValue(true);
    vi.mocked(getRecipeRatingSummary).mockResolvedValue({
      average: 4.8,
      count: 5,
      userRating: { stars: 5, reviewNote: null, photoUrl: null },
    });

    const res = await GET(
      new Request("http://localhost/api/recipes/barbari-bread/ratings?variation=classic"),
      { params: Promise.resolve({ slug: "barbari-bread" }) },
    );
    expect(res.status).toBe(200);
    expect((await res.json()).userRating).toEqual({ stars: 5, reviewNote: null, photoUrl: null });
    expect(getRecipeRatingSummary).toHaveBeenCalledWith("barbari-bread", "classic", "user-1");
  });

  it("POST enforces auth (401), rate limit (429), validation (400), and recipe existence (404)", async () => {
    vi.mocked(requireLiveMe).mockResolvedValueOnce({
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    } as never);
    const unauth = await POST(
      new Request("http://localhost/api/recipes/barbari-bread/ratings", {
        method: "POST",
        body: JSON.stringify({ variationSlug: "classic", stars: 5 }),
      }),
      { params: Promise.resolve({ slug: "barbari-bread" }) },
    );
    expect(unauth.status).toBe(401);

    vi.mocked(rateLimitAsync).mockResolvedValueOnce(false);
    const limited = await POST(
      new Request("http://localhost/api/recipes/barbari-bread/ratings", {
        method: "POST",
        body: JSON.stringify({ variationSlug: "classic", stars: 5 }),
      }),
      { params: Promise.resolve({ slug: "barbari-bread" }) },
    );
    expect(limited.status).toBe(429);

    const invalid = await POST(
      new Request("http://localhost/api/recipes/barbari-bread/ratings", {
        method: "POST",
        body: JSON.stringify({ variationSlug: "classic", stars: 0 }),
      }),
      { params: Promise.resolve({ slug: "barbari-bread" }) },
    );
    expect(invalid.status).toBe(400);

    vi.mocked(recipeExistsForRating).mockResolvedValueOnce(false);
    const notFound = await POST(
      new Request("http://localhost/api/recipes/ghost-recipe/ratings", {
        method: "POST",
        body: JSON.stringify({ variationSlug: "classic", stars: 5 }),
      }),
      { params: Promise.resolve({ slug: "ghost-recipe" }) },
    );
    expect(notFound.status).toBe(404);
  });

  it("POST upserts rating and revalidates recipe family and variation paths", async () => {
    vi.mocked(upsertRecipeRating).mockResolvedValue({
      rating: {
        id: "rr-1",
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        stars: 5,
        reviewNote: "عالی",
        photoUrl: null,
        updatedAt: "2026-12-08T12:00:00.000Z",
      },
      average: 4.9,
      count: 10,
    });

    const res = await POST(
      new Request("http://localhost/api/recipes/barbari-bread/ratings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ variationSlug: "classic", stars: 5, reviewNote: "عالی" }),
      }),
      { params: Promise.resolve({ slug: "barbari-bread" }) },
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, average: 4.9, count: 10 });
    expect(revalidatePath).toHaveBeenCalledWith("/recipes/barbari-bread");
    expect(revalidatePath).toHaveBeenCalledWith("/recipes/barbari-bread/classic");
  });
});
