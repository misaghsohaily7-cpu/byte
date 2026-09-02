import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { createIngredient } from "@/lib/repositories/recipes";

/**
 * POST /api/admin/ingredients (R4b-1) — create-on-type from the Bread
 * Builder's ingredient pickers (name + registry type + optional water
 * factor). Full ingredients manager = R4b-2.
 */
const schema = z.object({
  nameFa: z.string().trim().min(1).max(60),
  nameEn: z.string().trim().max(60).optional(),
  type: z.string().trim().min(1).max(30),
  waterFactor: z.number().min(0).max(2).optional(),
});

export async function POST(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const ingredient = await createIngredient(parsed.data);
    return NextResponse.json(ingredient, { status: 201 });
  } catch (error) {
    console.error("[api/admin/ingredients POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
