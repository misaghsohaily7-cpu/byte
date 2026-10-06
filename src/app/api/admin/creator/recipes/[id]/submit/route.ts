import { NextResponse } from "next/server";

import { requireRecipeAuthor } from "@/lib/admin-guard";
import { submitRecipeForApproval } from "@/lib/repositories/recipes";

/**
 * POST /api/admin/creator/recipes/[id]/submit (I2)
 *
 * The creator's "Submit for approval": moves their own recipe into the admin
 * approval queue (approvalStatus="pending"). Guarded by requireRecipeAuthor —
 * panel roles may submit any recipe, an influencer only their OWN (404
 * otherwise). Publishing stays admin/editor work.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const guard = await requireRecipeAuthor(id);
  if (!guard.ok) return guard.res;
  const ok = await submitRecipeForApproval(id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
