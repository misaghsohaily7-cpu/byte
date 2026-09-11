import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { adminUpdatePartner } from "@/lib/repositories/partners";

/**
 * PUT /api/admin/partners/[id] (PHASE 3A) — moderation + terms update:
 * { status?, commissionRate? (0–50), isTrusted? }. Partner status changes
 * revalidate the public surface (approved partner content visibility).
 */

const patchSchema = z.object({
  status: z.enum(["pending", "approved", "rejected", "suspended"]).optional(),
  /* H2 — verdict note shown to the partner on rejected/suspended status pages */
  reviewNote: z.string().trim().max(2000).optional(),
  commissionRate: z.number().min(0).max(50).optional(),
  isTrusted: z.boolean().optional(),
});

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_payload" }, { status: 400 });
    }
    const result = await adminUpdatePartner(id, parsed.data);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[admin/partners/id] error:", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
