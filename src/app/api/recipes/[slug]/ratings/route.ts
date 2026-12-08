import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { z, ZodError } from "zod";
import { authOptions } from "@/lib/auth";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { logError } from "@/lib/logger";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import { getRecipeCookCount } from "@/lib/repositories/cook-log";
import {
  getRecipeRatingSummary,
  recipeExistsForRating,
  recipeRatingInputSchema,
  upsertRecipeRating,
} from "@/lib/repositories/recipe-ratings";

const NO_STORE = { "Cache-Control": "no-store" };

const postRatingBodySchema = z.object({
  variationSlug: recipeRatingInputSchema.shape.variationSlug,
  stars: recipeRatingInputSchema.shape.stars,
  reviewNote: recipeRatingInputSchema.shape.reviewNote,
  photoUrl: recipeRatingInputSchema.shape.photoUrl,
});

async function resolveOptionalViewerId(): Promise<string | null> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return null;
  const live = await getLiveUser(userId).catch(() => null);
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) return null;
  return live.id;
}

/**
 * GET /api/recipes/[slug]/ratings?variation=<variationSlug>
 * Public aggregate rating + distinct cook count (+ viewer's own rating if signed in).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug: rawSlug } = await context.params;
  const slug = rawSlug?.trim() ?? "";
  if (!slug || slug.length > 120) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  const url = new URL(request.url);
  const variation = url.searchParams.get("variation")?.trim() || undefined;
  if (variation && variation.length > 120) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  try {
    const viewerUserId = await resolveOptionalViewerId();
    const [summary, cookCount] = await Promise.all([
      getRecipeRatingSummary(slug, variation, viewerUserId),
      getRecipeCookCount(slug),
    ]);
    return NextResponse.json(
      {
        average: summary.average,
        count: summary.count,
        userRating: summary.userRating,
        cookCount,
      },
      { headers: NO_STORE },
    );
  } catch (error) {
    logError("[api/recipes/[slug]/ratings GET]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}

/**
 * POST /api/recipes/[slug]/ratings
 * Requires live signed-in user; rate-limited; upserts 1–5★ rating and
 * revalidates only this recipe's public pages.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  const { slug: rawSlug } = await context.params;
  const slug = rawSlug?.trim() ?? "";
  if (!slug || slug.length > 120) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  if (!(await rateLimitAsync(`recipe-rating:${me.userId}`, 20, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  const parsed = postRatingBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  try {
    if (!(await recipeExistsForRating(slug))) {
      return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
    }

    const result = await upsertRecipeRating(me.userId, {
      recipeSlug: slug,
      variationSlug: parsed.data.variationSlug,
      stars: parsed.data.stars,
      reviewNote: parsed.data.reviewNote,
      photoUrl: parsed.data.photoUrl,
    });

    try {
      revalidatePath(`/recipes/${slug}`);
      revalidatePath(`/recipes/${slug}/${parsed.data.variationSlug}`);
    } catch {
      /* ignore when outside Next request store (e.g. unit tests) */
    }

    return NextResponse.json(
      {
        ok: true,
        rating: result.rating,
        average: result.average,
        count: result.count,
      },
      { status: 200, headers: NO_STORE },
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
    }
    logError("[api/recipes/[slug]/ratings POST]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}
