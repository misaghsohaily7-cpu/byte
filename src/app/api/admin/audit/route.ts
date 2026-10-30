import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { listAdminAuditEvents } from "@/lib/repositories/admin-audit";

export async function GET(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const rawLimit = new URL(request.url).searchParams.get("limit");
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json({ error: "invalid_limit" }, { status: 400 });
  }

  const events = await listAdminAuditEvents(limit);
  return NextResponse.json({ events });
}
