import { NextResponse } from "next/server";
import { requireVariationAuthor } from "@/lib/admin-guard";
import { cloneVariation } from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * POST /api/admin/variations/[vid]/clone (R4b-1) — deep copy (formula rows +
 * steps + all Bread Builder groups). Clone ALWAYS starts as a draft.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ vid: string }> },
) {
  const { vid } = await params;
  const guard = await requireVariationAuthor(vid);
  if (!guard.ok) return guard.res;
  try {
    const copy = await cloneVariation(vid);
    revalidateContent();
    return NextResponse.json(copy, { status: 201 });
  } catch (error) {
    if ((error as Error).message === "not_found") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    console.error("[api/admin/variations/[vid]/clone]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
