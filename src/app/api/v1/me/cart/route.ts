import { GET as legacyGetCart, POST as legacyPostCart } from "@/app/api/me/cart/route";
import { wrapLegacyResponseAsV1 } from "@/lib/api/v1";

export const dynamic = "force-dynamic";

/** GET /api/v1/me/cart — versioned envelope wrapper around `/api/me/cart`. */
export async function GET() {
  const res = await legacyGetCart();
  return wrapLegacyResponseAsV1(res);
}

/** POST /api/v1/me/cart — versioned envelope wrapper around `/api/me/cart`. */
export async function POST(request: Request) {
  const res = await legacyPostCart(request);
  return wrapLegacyResponseAsV1(res);
}
