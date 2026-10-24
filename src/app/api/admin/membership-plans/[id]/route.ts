import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { getClubLaunchReadiness, updatePlanForAdmin } from "@/lib/repositories/members";
import { db } from "@/lib/db";

const patchSchema = z.object({
  priceToman: z.number().int().min(10_000).max(100_000_000),
  isActive: z.boolean(),
});

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  const plan = await db.membershipPlan.findUnique({ where: { id }, select: { accessLevel: true } });
  if (!plan) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const readiness = await getClubLaunchReadiness();
  if (parsed.data.isActive && plan.accessLevel === "pro" && !readiness.proReady) {
    return NextResponse.json({ error: "pro_tools_not_ready" }, { status: 409 });
  }
  const saved = await updatePlanForAdmin({
    id,
    actorId: guard.userId,
    priceAmount: parsed.data.priceToman,
    isActive: parsed.data.isActive,
  });
  return saved ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
