import {
  GET as legacyGetSmsPreferences,
  PATCH as legacyPatchSmsPreferences,
} from "@/app/api/me/sms-preferences/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** GET /api/v1/me/sms-preferences — versioned envelope wrapper around `/api/me/sms-preferences`. */
export async function GET() {
  const res = await legacyGetSmsPreferences();
  return wrapLegacyResponseAsV1(res);
}

/** PATCH /api/v1/me/sms-preferences — versioned envelope wrapper around `/api/me/sms-preferences`. */
export async function PATCH(request: Request) {
  const res = await legacyPatchSmsPreferences(request);
  return wrapLegacyResponseAsV1(res);
}
