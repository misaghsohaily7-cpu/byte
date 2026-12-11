import {
  DELETE as legacyDeleteFollow,
  GET as legacyGetFollow,
  POST as legacyPostFollow,
} from "@/app/api/follows/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** GET /api/v1/follows — versioned envelope wrapper around `/api/follows`. */
export async function GET(request: Request) {
  const res = await legacyGetFollow(request);
  return wrapLegacyResponseAsV1(res);
}

/** POST /api/v1/follows — versioned envelope wrapper around `/api/follows`. */
export async function POST(request: Request) {
  const res = await legacyPostFollow(request);
  return wrapLegacyResponseAsV1(res);
}

/** DELETE /api/v1/follows — versioned envelope wrapper around `/api/follows`. */
export async function DELETE(request: Request) {
  const res = await legacyDeleteFollow(request);
  return wrapLegacyResponseAsV1(res);
}
