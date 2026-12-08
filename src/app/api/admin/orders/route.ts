import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { logError } from "@/lib/logger";
import {
  getAdminShopOrdersSummary,
  listAdminShopOrders,
  type AdminShopOrderFilter,
} from "@/lib/repositories/shop-fulfillments";

export const dynamic = "force-dynamic";

const VALID_FILTERS = new Set<AdminShopOrderFilter>(["first_party", "all", "ops_review"]);

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const searchParams = new URL(request.url).searchParams;
    const rawFilter = searchParams.get("filter")?.trim() ?? "all";
    const filter: AdminShopOrderFilter = VALID_FILTERS.has(rawFilter as AdminShopOrderFilter)
      ? (rawFilter as AdminShopOrderFilter)
      : "all";
    const status = searchParams.get("status")?.trim() || undefined;
    const limitParam = searchParams.get("limit");
    const parsedLimit = limitParam ? Number.parseInt(limitParam, 10) : undefined;
    const limit =
      parsedLimit && Number.isFinite(parsedLimit) ? parsedLimit : undefined;

    const [orders, summary] = await Promise.all([
      listAdminShopOrders({ filter, status, limit }),
      getAdminShopOrdersSummary(),
    ]);

    return privateJson({ orders, summary });
  } catch (error) {
    logError("[api/admin/orders GET]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return privateJson({ error: "server_error" }, 500);
  }
}
