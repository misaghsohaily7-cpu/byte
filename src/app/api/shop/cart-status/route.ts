import { NextResponse } from "next/server";
import { z } from "zod";
import { readBoundedJson } from "@/lib/bounded-json";
import { resolveViewer } from "@/lib/membership";
import { getCurrentShopCartProductStatuses } from "@/lib/repositories/shop-cart";
import { logError } from "@/lib/logger";

export const dynamic = "force-dynamic";

const requestSchema = z.object({
  slugs: z.array(z.string().trim().min(1).max(120)).max(100),
}).strict();

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

/** Fresh server-authoritative price and stock check for the current cart. */
export async function POST(request: Request) {
  const body = await readBoundedJson(request, 16_000);
  if (!body.ok) {
    return privateJson({ error: body.reason === "too_large" ? "payload_too_large" : "invalid_json" }, body.reason === "too_large" ? 413 : 400);
  }
  const parsed = requestSchema.safeParse(body.value);
  if (!parsed.success) return privateJson({ error: "invalid_input" }, 400);

  try {
    const viewer = await resolveViewer();
    const items = await getCurrentShopCartProductStatuses(parsed.data.slugs, viewer.accessLevel !== "public");
    return privateJson({ items });
  } catch (error) {
    logError("[api/shop/cart-status POST]", error);
    return privateJson({ error: "server_error" }, 500);
  }
}
