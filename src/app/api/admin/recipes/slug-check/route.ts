import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanelOrInfluencer } from "@/lib/admin-guard";
import { isSlugTaken, suggestRecipeSlug } from "@/lib/repositories/recipes";

/**
 * GET /api/admin/recipes/slug-check?slug=&excludeId= (R4b-1)
 * → { taken: boolean, suggestion: string }  — uniqueness check + free-slug
 *   proposal for the editor's auto-gen + editable slug field.
 */
export async function GET(request: Request) {
  const guard = await requirePanelOrInfluencer();
  if (!guard.ok) return guard.res;
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const titleEn = url.searchParams.get("titleEn") ?? "";
  const excludeId = url.searchParams.get("excludeId") ?? undefined;

  if (!slug && !titleEn) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const target = slug || (await suggestRecipeSlug(titleEn));
    const taken = await isSlugTaken(target, excludeId);
    const suggestion = taken ? await suggestRecipeSlug(titleEn || target) : target;
    return NextResponse.json({ taken, suggestion });
  } catch (error) {
    console.error("[api/admin/recipes/slug-check]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
