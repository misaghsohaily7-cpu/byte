import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import { extendMembership, revokeMembership, recordMembershipAudit } from "@/lib/repositories/members";

/**
 * /api/admin/members/[id] (R5b Phase 4) — row actions, ADMIN-ONLY.
 * PATCH { action: "revoke" } → status → "cancelled"
 * PATCH { action: "extend", days } → +days on the active/expiry timeline
 *   (lifetime rows answer 409 not_extendable — nothing to extend)
 */
const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("revoke") }),
  z.object({ action: z.literal("extend"), days: z.number().int().min(1).max(3650) }),
]);

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  if (parsed.data.action === "revoke") {
    const changed = await revokeMembership(id);
    if (!changed) {
      return NextResponse.json({ error: "already_cancelled" }, { status: 409 });
    }
    await recordMembershipAudit({ actorId: guard.userId, action: "membership_revoked", entityType: "subscription", entityId: id });
    return NextResponse.json({ ok: true });
  }

  const result = await extendMembership(id, parsed.data.days);
  if (!result.ok) {
    return NextResponse.json({ error: result.code }, { status: 409 });
  }
  await recordMembershipAudit({ actorId: guard.userId, action: "membership_extended", entityType: "subscription", entityId: id, after: { days: parsed.data.days } });
  return NextResponse.json({ ok: true });
}
