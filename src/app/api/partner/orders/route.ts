import { NextResponse } from "next/server";
import { logError } from "@/lib/logger";
import { requirePartner } from "@/lib/partner-guard";
import {
  getPartnerSalesSummary,
  listPartnerFulfillments,
} from "@/lib/repositories/shop-fulfillments";

export const dynamic = "force-dynamic";

function privateJson(body: unknown, status = 200) {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  return response;
}

export async function GET(request: Request) {
  const guard = await requirePartner();
  if (!guard.ok) return guard.res;

  try {
    const status = new URL(request.url).searchParams.get("status") ?? undefined;
    const [orders, summary] = await Promise.all([
      listPartnerFulfillments(guard.partner.id, status),
      getPartnerSalesSummary(guard.partner.id),
    ]);
    return privateJson({ orders, summary });
  } catch (error) {
    logError("[api/partner/orders GET]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return privateJson({ error: "server_error" }, 500);
  }
}
