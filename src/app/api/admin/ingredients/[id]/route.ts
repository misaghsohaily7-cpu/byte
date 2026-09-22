import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { deleteIngredient, updateIngredient } from "@/lib/repositories/taxonomy";
import {
  IngredientOntologySchema,
  NutritionPer100Schema,
  firstField,
} from "@/lib/schemas/ingredient";

/**
 * /api/admin/ingredients/[id] (R4b-2, ONT1, UI2) — PATCH edit (name/type/
 * waterFactor/unit + the ONT1 ontology slice: foodonId/gtin/densityGperMl/
 * defaultGroupJson/verticalIds/allergenTagSlugs, + the per-100 g nutrition
 * panel with "manual" provenance — hydration math revalidates) / DELETE
 * blocked while in use.
 */
const patchSchema = z
  .object({
    nameFa: z.string().trim().min(1).max(60).optional(),
    nameEn: z.string().trim().min(1).max(60).optional(),
    type: z.string().trim().min(1).max(30).optional(),
    waterFactor: z.number().min(0).max(2).optional(),
    unit: z.string().max(20).nullable().optional(),
  })
  .merge(IngredientOntologySchema)
  .merge(z.object({ nutritionPer100: NutritionPer100Schema.optional() }));

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_input", field: firstField(parsed.error) },
      { status: 400 },
    );
  }
  const result = await updateIngredient(id, parsed.data);
  if (!result.ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  const result = await deleteIngredient(id);
  if (result.ok) return NextResponse.json({ ok: true });
  if (result.reason === "in_use") {
    return NextResponse.json({ error: "in_use", usageCount: result.usageCount }, { status: 409 });
  }
  return NextResponse.json({ error: "not_found" }, { status: 404 });
}
