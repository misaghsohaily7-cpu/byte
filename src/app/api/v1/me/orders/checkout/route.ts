import { POST as legacyPostCheckout } from "@/app/api/me/shop-orders/checkout/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** POST /api/v1/me/orders/checkout — versioned envelope wrapper around shop checkout. */
export async function POST(request: Request) {
  const res = await legacyPostCheckout(request);
  return wrapLegacyResponseAsV1(res);
}
