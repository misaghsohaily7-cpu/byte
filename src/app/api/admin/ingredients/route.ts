import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { createIngredientFull, listIngredientsWithUsage } from "@/lib/repositories/taxonomy";
import { IngredientOntologySchema, firstField } from "@/lib/schemas/ingredient";

/**
 * /api/admin/ingredients (R4b-2, ONT1) — GET list with usage counts +
 * ontology fields / POST create with unit + waterFactor + the ONT1
 * ingredient-ontology slice (G9 fields optional; refs pruned registry-side).
 * Create-on-type from the Bread Builder lands here too (no ontology fields).
 */
export async function GET() {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    const ingredients = await listIngredientsWithUsage();
    return NextResponse.json({ ingredients });
  } catch (error) {
    console.error("[api/admin/ingredients GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z
  .object({
    nameFa: z.string().trim().min(1).max(60),
    nameEn: z.string().trim().max(60).optional(),
    type: z.string().trim().min(1).max(30),
    waterFactor: z.number().min(0).max(2).optional(),
    unit: z.string().trim().max(20).nullable().optional(),
  })
 .merge(IngredientOntologySchema);

export async function POST(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_input", field: firstField(parsed.error) },
      { status: 400 },
    );
  }
  try {
    const ingredient = await createIngredientFull(parsed.data);
    return NextResponse.json(ingredient, { status: 201 });
  } catch (error) {
    console.error("[api/admin/ingredients POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
