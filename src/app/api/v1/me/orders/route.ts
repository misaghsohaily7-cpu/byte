import { v1Error, v1Ok, wrapLegacyResponseAsV1 } from "@/lib/api/v1";
import { logError } from "@/lib/logger";
import { requireLiveMe } from "@/lib/me-guard";
import { listMyShopOrders } from "@/lib/repositories/shop-fulfillments";

export const dynamic = "force-dynamic";

/** GET /api/v1/me/orders — buyer's placed orders with per-partner fulfillment tracking. */
export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return wrapLegacyResponseAsV1(gate.res);

  try {
    const orders = await listMyShopOrders(gate.userId);
    return v1Ok({ orders }, { cache: "private" });
  } catch (error) {
    logError("[api/v1/me/orders GET]", error);
    return v1Error("server_error", 500);
  }
}
