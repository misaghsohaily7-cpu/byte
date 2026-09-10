import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { setApprovalStatus } from "@/lib/repositories/partners";

/**
 * PUT /api/admin/approvals/[type]/[id] (PHASE 3A) — set approvalStatus
 * (approve → shows publicly; reject → hidden). type: products|recipes.
 */

const bodySchema = z.object({
  approvalStatus: z.enum(["pending", "approved", "rejected"]),
});

export async function PUT(request: Request, { params }: { params: Promise<{ type: string; id: string }> }) {
  const guard = await requireAdmin();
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
    console.error("[admin/approvals] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
