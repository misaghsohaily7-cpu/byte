import {
  GET as legacyGetRatings,
  POST as legacyPostRatings,
} from "@/app/api/recipes/[slug]/ratings/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** GET /api/v1/recipes/[slug]/ratings — versioned envelope wrapper around `/api/recipes/[slug]/ratings`. */
export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const res = await legacyGetRatings(request, context);
  return wrapLegacyResponseAsV1(res);
}

/** POST /api/v1/recipes/[slug]/ratings — versioned envelope wrapper around `/api/recipes/[slug]/ratings`. */
export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const res = await legacyPostRatings(request, context);
  return wrapLegacyResponseAsV1(res);
}
