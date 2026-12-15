import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import {
  getNutritionPolicy,
  nutritionPolicySchema,
  saveNutritionPolicy,
} from "@/lib/nutrition-policy";
import { revalidateContent } from "@/lib/revalidate-content";

export async function GET() {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  try {
    const [policy, healthRecipes] = await Promise.all([
      getNutritionPolicy(),
      db.recipe.findMany({
        where: {
          OR: [
            { verticalId: "health" },
            { secondaryVerticals: { some: { id: "health" } } },
          ],
        },
        orderBy: [{ published: "desc" }, { updatedAt: "desc" }],
        select: {
          id: true,
          slug: true,
          titleFa: true,
          titleEn: true,
          published: true,
        },
      }),
    ]);

    return NextResponse.json(
      { policy, healthRecipes },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("[api/admin/settings/nutrition GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = nutritionPolicySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const policy = await saveNutritionPolicy(parsed.data);
    revalidateContent();
    return NextResponse.json({ policy });
  } catch (error) {
    console.error("[api/admin/settings/nutrition PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
