import { NextRequest, NextResponse } from "next/server";
import { searchNutritionToolRecipes } from "@/lib/tools/calc-payload";
import { canUseTool, getClubPolicy } from "@/lib/club-policy";
import { resolveViewer } from "@/lib/membership";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const [policy, viewer] = await Promise.all([getClubPolicy(), resolveViewer()]);
  if (!canUseTool(policy, "nutrition-from-ingredients", viewer.accessLevel, viewer.entitlementSnapshot)) {
    return NextResponse.json({ error: "tool_unavailable" }, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }
  const query = request.nextUrl.searchParams.get("q") ?? "";
  if (query.trim().length < 2) {
    return NextResponse.json({ recipes: [] }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const recipes = await searchNutritionToolRecipes(query);
  return NextResponse.json({ recipes }, { headers: { "Cache-Control": "private, no-store" } });
}
