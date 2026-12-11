import { POST as legacyPostValidateCoupon } from "@/app/api/coupons/validate/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** POST /api/v1/coupons/validate — versioned envelope wrapper around `/api/coupons/validate`. */
export async function POST(request: Request) {
  const res = await legacyPostValidateCoupon(request);
  return wrapLegacyResponseAsV1(res);
}
