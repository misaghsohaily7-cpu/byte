import { NextResponse } from "next/server";
import { z } from "zod";
import { readBoundedJson } from "@/lib/bounded-json";
import { requireLiveMe } from "@/lib/me-guard";
import { logError } from "@/lib/logger";
import { rateLimitAsync } from "@/lib/rate-limit";
import { createShopOrderDraft, ShopOrderDraftError } from "@/lib/repositories/shop-orders";
import { listMyShopOrders } from "@/lib/repositories/shop-fulfillments";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  items: z.array(z.object({
    productId: z.string().min(1).max(64),
    variantId: z.string().min(1).max(64).optional(),
    quantity: z.number().int().min(1).max(99),
  }).strict()).min(1).max(50).superRefine((items, context) => {
    const seen = new Set<string>();
    items.forEach((item, index) => {
      const key = `${item.productId}\u0000${item.variantId ?? ""}`;
      if (seen.has(key)) context.addIssue({ code: "custom", path: [index], message: "duplicate_item" });
      seen.add(key);
    });
  }),
}).strict();

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

/** List the authenticated shopper's non-draft orders with per-seller tracking. */
export async function GET(request: Request) {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  try {
    const orders = await listMyShopOrders(gate.userId);
    return privateJson({ orders });
  } catch (error) {
    logError("[api/me/shop-orders GET]", error, { requestId: request.headers.get("x-request-id") });
    return privateJson({ error: "server_error" }, 500);
  }
}

/** Create a priced draft only. This endpoint does not initiate a payment. */
export async function POST(request: Request) {
  const gate = await requireLiveMe();
  if (!gate.ok) return gate.res;
  if (!(await rateLimitAsync(`shop-order-draft:${gate.userId}`, 10, 60_000))) {
    return privateJson({ error: "rate_limited" }, 429);
  }

  const body = await readBoundedJson(request, 24_000);
  if (!body.ok) {
    return privateJson({ error: body.reason === "too_large" ? "payload_too_large" : "invalid_json" }, body.reason === "too_large" ? 413 : 400);
  }
  const parsed = requestSchema.safeParse(body.value);
  if (!parsed.success) return privateJson({ error: "invalid_input" }, 400);

  try {
    const order = await createShopOrderDraft(gate.userId, parsed.data.items);
    return privateJson({
      order: {
        ...order,
        subtotalAmountToman: order.subtotalAmountToman.toString(),
        shippingAmountToman: order.shippingAmountToman?.toString() ?? null,
        totalAmountToman: order.totalAmountToman?.toString() ?? null,
        items: order.items.map((item) => ({
          ...item,
          unitPriceAmountToman: item.unitPriceAmountToman.toString(),
          lineTotalAmountToman: item.lineTotalAmountToman.toString(),
        })),
      },
    }, 201);
  } catch (error) {
    if (error instanceof ShopOrderDraftError) {
      const status = error.code === "invalid_order" ? 400 : 409;
      return privateJson({ error: error.code }, status);
    }
    logError("[api/me/shop-orders POST]", error, { requestId: request.headers.get("x-request-id") });
    return privateJson({ error: "server_error" }, 500);
  }
}
