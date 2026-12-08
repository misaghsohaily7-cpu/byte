import {
  GET as legacyGetCookLog,
  PATCH as legacyPatchCookLog,
  POST as legacyPostCookLog,
} from "@/app/api/me/cook-log/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** GET /api/v1/me/cook-log — versioned envelope wrapper around `/api/me/cook-log`. */
export async function GET(request: Request) {
  const res = await legacyGetCookLog(request);
  return wrapLegacyResponseAsV1(res);
}

/** POST /api/v1/me/cook-log — versioned envelope wrapper around `/api/me/cook-log`. */
export async function POST(request: Request) {
  const res = await legacyPostCookLog(request);
  return wrapLegacyResponseAsV1(res);
}

/** PATCH /api/v1/me/cook-log — versioned envelope wrapper around `/api/me/cook-log`. */
export async function PATCH(request: Request) {
  const res = await legacyPatchCookLog(request);
  return wrapLegacyResponseAsV1(res);
}
