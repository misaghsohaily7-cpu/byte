import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdmin } from "@/lib/admin-guard";
import { rejectVerification, verifyInfluencer } from "@/lib/repositories/users";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * POST /api/admin/verifications/[id] (I6) — ADMIN decision on a creator's
 * verification request. `verify` grants Level 3; `reject` records a note and
 * clears the proof (the creator must re-submit). The automated handle check
 * NEVER gates this — a "blocked" check still allows a manual verify.
 */
export const runtime = "nodejs";

const bodySchema = z.object({
  action: z.enum(["verify", "reject"]),
  note: z.string().trim().max(500).nullable().optional(),
});

export async function POST(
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
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const ok =
    parsed.data.action === "verify"
      ? await verifyInfluencer(id, guard.userId)
      : await rejectVerification(id, parsed.data.note ?? null);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });

  /* the public /creators/[handle] badge lives on the content surface */
  revalidateContent();
  return NextResponse.json({ ok: true });
}
