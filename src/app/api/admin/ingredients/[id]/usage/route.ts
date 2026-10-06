import { NextResponse } from "next/server";

import { requirePanel } from "@/lib/admin-guard";
import { getIngredientUsage } from "@/lib/repositories/taxonomy";

/**
 * Rail E7 — GET /api/admin/ingredients/[id]/usage
 *
 * The impact drill-down behind the ingredient edit dialog / delete + save
 * confirmations: every recipe referencing this ingredient, grouped, ordered
 * by updatedAt DESC. One aggregation query (no N+1). An unknown id yields an
 * empty list rather than 404 — the dialog only ever asks about a row it
 * already holds, so "no rows" is the honest answer.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  const usage = await getIngredientUsage(id);
  return NextResponse.json({ usage });
}
