import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { setApprovalStatus } from "@/lib/repositories/partners";
import { logError } from "@/lib/logger";

/**
 * PUT /api/admin/approvals/[type]/[id] (PHASE 3A) — set approvalStatus
 * (approve → shows publicly; reject → hidden). type: products|recipes.
 * P2 role panels → requirePanel (content approval is editor work).
 */

const bodySchema = z.object({
  approvalStatus: z.enum(["pending", "approved", "rejected"]),
});

export async function PUT(request: Request, { params }: { params: Promise<{ type: string; id: string }> }) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  try {
    const { type, id } = await params;
    if (type !== "products" && type !== "recipes") {
      return NextResponse.json({ error: "invalid_type" }, { status: 400 });
    }
    const body = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }
    const ok = await setApprovalStatus(type, id, parsed.data.approvalStatus);
    if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "publish_incomplete") {
      return NextResponse.json({ error: "publish_incomplete" }, { status: 409 });
    }
    logError("[admin/approvals PUT]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
