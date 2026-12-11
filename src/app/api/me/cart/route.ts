import { NextResponse } from "next/server";
import { z } from "zod";
import { readBoundedJson } from "@/lib/bounded-json";
import { requireLiveMe } from "@/lib/me-guard";
import { logError } from "@/lib/logger";
import { rateLimitAsync } from "@/lib/rate-limit";
import { applyShopCartRequest, getMyShopCart, ShopCartError } from "@/lib/repositories/shop-cart";

export const dynamic = "force-dynamic";

const requestId = z.string().uuid();
const slug = z.string().trim().min(1).max(120);
const guestPrice = z.union([z.string().regex(/^[0-9]{1,15}$/), z.null()])
  .optional()
  .refine((value) => value == null || BigInt(value) > BigInt(0));
const guestItem = z.object({
  slug,
  qty: z.number().int().min(1).max(99),
  // Display-only history for guest carts. The server never uses it for order pricing.
  unitPriceToman: guestPrice,
}).strict();
const requestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), requestId, slug, qty: z.number().int().min(1).max(99) }).strict(),
  z.object({ action: z.literal("set"), requestId, slug, qty: z.number().int().min(0).max(99) }).strict(),
  z.object({
    action: z.literal("accept-price"),
    requestId,
    slug,
    expectedPriceToman: z.string().regex(/^[0-9]{1,15}$/).refine((value) => BigInt(value) > BigInt(0)),
  }).strict(),
  z.object({ action: z.literal("remove"), requestId, slug }).strict(),
  z.object({ action: z.literal("clear"), requestId }).strict(),
  z.object({
    action: z.literal("merge"),
    requestId,
    items: z.array(guestItem).max(100).superRefine((items, context) => {
      const seen = new Set<string>();
      items.forEach((item, index) => {
        if (seen.has(item.slug)) context.addIssue({ code: "custom", path: [index, "slug"], message: "duplicate_slug" });
        seen.add(item.slug);
      });
    }),
  }).strict(),
]);

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  try {
    return privateJson(await getMyShopCart(gate.userId));
  } catch (error) {
    logError("[api/me/cart GET]", error);
    return privateJson({ error: "server_error" }, 500);
  }
}

export async function POST(request: Request) {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  if (!(await rateLimitAsync(`shop-cart:${gate.userId}`, 90, 60_000))) return privateJson({ error: "rate_limited" }, 429);

  const body = await readBoundedJson(request, 32_000);
  if (!body.ok) {
    return privateJson({ error: body.reason === "too_large" ? "payload_too_large" : "invalid_json" }, body.reason === "too_large" ? 413 : 400);
  }
  const parsed = requestSchema.safeParse(body.value);
  if (!parsed.success) return privateJson({ error: "invalid_input" }, 400);

  try {
    return privateJson(await applyShopCartRequest(gate.userId, parsed.data));
  } catch (error) {
    if (error instanceof ShopCartError) {
      const status = error.code === "cart_item_unavailable" ? 409 : 409;
      return privateJson({ error: error.code, ...(error.currentPriceToman ? { currentPriceToman: error.currentPriceToman } : {}) }, status);
    }
    logError("[api/me/cart POST]", error, { requestId: request.headers.get("x-request-id") });
    return privateJson({ error: "server_error" }, 500);
  }
}
