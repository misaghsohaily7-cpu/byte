import { NextResponse } from "next/server";
import { requirePanel } from "@/lib/admin-guard";
import { getRegistries } from "@/lib/repositories/recipes";

/**
 * GET /api/admin/registries (R4b-1) — admin editor pickers bundle:
 * verticals, tags, ingredients (with waterFactor), recipes/articles/products
 * light lists (related pickers). API-call scope — 6 queries per call, never
 * counted against a page render.
 */
export async function GET() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    const bundle = await getRegistries();
    return NextResponse.json(bundle);
  } catch (error) {
    console.error("[api/admin/registries]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
