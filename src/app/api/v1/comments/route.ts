import {
  GET as legacyGetComments,
  POST as legacyPostComments,
} from "@/app/api/comments/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** GET /api/v1/comments — versioned envelope wrapper around `/api/comments`. */
export async function GET(request: Request) {
  const res = await legacyGetComments(request);
  return wrapLegacyResponseAsV1(res);
}

/** POST /api/v1/comments — versioned envelope wrapper around `/api/comments`. */
export async function POST(request: Request) {
  const res = await legacyPostComments(request);
  return wrapLegacyResponseAsV1(res);
}
