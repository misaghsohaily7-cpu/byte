import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  deleteAdminRecipe,
  getAdminRecipe,
  updateAdminRecipe,
  type AdminStepBlock,
  type RecipeSeoFields,
  type RecipeUpdateBase,
  type VariationMetaUpdate,
} from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * /api/admin/recipes/[id] (R4b-1) — panel-role gated.
 *  GET    → full editor payload (1 query: recipe+variations+items+registry join)
 *  PATCH  → { base?, seo?, variations?: [meta + steps] }  — NEVER touches
 *           publish states (those live in /publish) or formula rows (PUT
 *           /variations/[vid]/formula). Autosave and explicit save share
 *           this endpoint (autosave simply omits formula rows).
 *  DELETE → cascade delete + revalidate sweep
 */

const stepSchema = z.object({
  text_fa: z.string().max(4000).default(""),
  text_en: z.string().max(4000).default(""),
  image: z.string().max(300).optional(),
  timer_min: z.number().int().min(0).max(6000).optional(),
  is_pro_tip: z.boolean().optional(),
});

const baseSchema = z.object({
  titleFa: z.string().trim().min(2).max(120).optional(),
  titleEn: z.string().trim().min(2).max(120).optional(),
  descriptionFa: z.string().max(2000).optional(),
  descriptionEn: z.string().max(2000).optional(),
  storyFa: z.array(z.string().max(8000)).max(30).optional(),
  storyEn: z.array(z.string().max(8000)).max(30).optional(),
  image: z.string().max(500).optional(),
  verticalId: z.string().min(1).optional(),
  category: z.string().max(300).nullable().optional(),
  difficulty: z.string().max(20).optional(),
  /* H2 — minutes 0–600 (DB max is 45/25); related-id elements bounded */
  prepMin: z.number().int().min(0).max(600).optional(),
  cookMin: z.number().int().min(0).max(600).optional(),
  featured: z.boolean().optional(),
  isPro: z.boolean().optional(),
  tagSlugs: z.array(z.string().max(80)).max(30).optional(),
  relatedRecipeIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedArticleIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedProductIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  slug: z.string().max(80).optional(),
});

const seoSchema = z.object({
  metaTitleFa: z.string().max(200).nullable().optional(),
  metaTitleEn: z.string().max(200).nullable().optional(),
  metaDescriptionFa: z.string().max(400).nullable().optional(),
  metaDescriptionEn: z.string().max(400).nullable().optional(),
});

const variationSchema = z.object({
  id: z.string().min(1),
  slug: z.string().max(80).optional(),
  nameFa: z.string().max(120).optional(),
  nameEn: z.string().max(120).optional(),
  source: z.string().max(300).optional(),
  targetPieces: z.number().int().min(0).max(9999).optional(),
  targetWeightPerPieceG: z.number().min(0).max(100000).optional(),
  fermentType: z.string().max(40).optional(),
  fermentHours: z.number().min(0).max(2000).optional(),
  fermentTempC: z.number().min(-40).max(400).optional(),
  published: z.boolean().optional(),
  isPro: z.boolean().optional(),
  proNotesFa: z.string().max(4000).nullable().optional(),
  proNotesEn: z.string().max(4000).nullable().optional(),
  prefermentType: z.string().max(40).nullable().optional(),
  prefermentFlourPct: z.number().min(0).max(100).nullable().optional(),
  prefermentHydrationPct: z.number().min(0).max(200).nullable().optional(),
  prefermentYeastPct: z.number().min(0).max(100).nullable().optional(),
  starterHydrationPct: z.number().min(0).max(200).nullable().optional(),
  topping: z.unknown().nullable().optional(),
  bakingProfile: z.unknown().nullable().optional(),
  steps: z.array(stepSchema).max(60).optional(),
});

const patchSchema = z.object({
  base: baseSchema.optional(),
  seo: seoSchema.optional(),
  variations: z.array(variationSchema).max(30).optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  const recipe = await getAdminRecipe(id);
  if (!recipe) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ recipe });
}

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
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    await updateAdminRecipe(id, {
      base: parsed.data.base as RecipeUpdateBase | undefined,
      seo: parsed.data.seo as RecipeSeoFields | undefined,
      variations: parsed.data.variations as VariationMetaUpdate[] | undefined,
    });
    // base renames / tag changes affect lists + detail pages
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as Error).message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    if ((error as { code?: string }).code === "P2025") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    console.error("[api/admin/recipes/[id] PATCH]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  const ok = await deleteAdminRecipe(id);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// keep the type import honest for tooling
export type _Step = AdminStepBlock;
