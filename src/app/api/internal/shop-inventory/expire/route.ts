import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { releaseExpiredShopInventoryReservations } from "@/lib/repositories/shop-orders";

function tokenMatches(provided: string, expected: string): boolean {
  const suppliedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(suppliedHash, expectedHash);
}

/** Scheduler entry point. Configure BYTE_INVENTORY_SECRET and call periodically. */
export async function POST(request: Request) {
  const expected = process.env.BYTE_INVENTORY_SECRET?.trim();
  if (!expected) return NextResponse.json({ error: "scheduler_not_configured" }, { status: 503 });
  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!provided || !tokenMatches(provided, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const result = await releaseExpiredShopInventoryReservations();
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
