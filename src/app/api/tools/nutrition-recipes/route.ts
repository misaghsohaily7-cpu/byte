import { NextRequest, NextResponse } from "next/server";
import { searchNutritionToolRecipes } from "@/lib/tools/calc-payload";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  if (query.trim().length < 2) {
    return NextResponse.json({ recipes: [] }, { headers: { "Cache-Control": "private, no-store" } });
  }

  const recipes = await searchNutritionToolRecipes(query);
  return NextResponse.json({ recipes }, { headers: { "Cache-Control": "private, no-store" } });
}
