import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecipeAuthor } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import {
  deleteVariation,
  getAdminVariationForEdit,
  updateAdminVariationFull,
} from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";
import { safeExternalUrl } from "@/lib/safe-external-url";
import { MODE_STAGE_VALUES, PIXEL_SCENE_VALUES } from "@/lib/schemas/content-json";
import { MEASURE_MODE_ENUM, UNIT_ENUM } from "@/lib/units";
import { listAuthors } from "@/lib/repositories/users";

const stepBlock = z.object({
  text_fa: z.string().trim().min(1).max(2000),
  text_en: z.string().trim().min(1).max(2000),
  image: z.string().max(500).optional(),
  timer_min: z.number().int().min(0).max(10_000).optional(),
  mode_stage: z.enum(MODE_STAGE_VALUES).optional(),
  pixel_scene: z.enum(PIXEL_SCENE_VALUES).optional(),
  duration_seconds: z.number().int().min(1).max(86_400).optional(),
  water_add_g: z.number().min(0).max(200_000).optional(),
  is_pro_tip: z.boolean().optional(),
  access_level: z.enum(["public", "club", "pro"]).optional(),
});

// UNIFIED QUANTITY MODEL — unit optional (missing → "g", legacy safe)
const formulaRow = z.object({
  ingredientId: z.string().min(1).max(80),
  bakersPct: z.number().min(0).max(1000),
  isFlour: z.boolean(),
  isWater: z.boolean(),
  unit: z.enum(UNIT_ENUM).optional(),
});

const editSchema = z.object({
  nameFa: z.string().trim().min(1).max(120),
  nameEn: z.string().trim().min(1).max(120),
  authorId: z.string().min(1).max(64).nullable().optional(),
  difficulty: z.enum(["easy", "medium", "advanced", "professional"]).nullable().optional(),
  servings: z.number().int().min(1).max(9999).nullable().optional(),
  source: z.string().max(200),
  videoUrl: z.string().trim().max(500).nullable().optional(),
  targetPieces: z.number().int().min(1).max(1000),
  targetWeightPerPieceG: z.number().min(1).max(10_000),
  fermentType: z.string().min(1).max(80),
  fermentHours: z.number().min(0).max(1000),
  fermentTempC: z.number().min(-50).max(500),
  published: z.boolean(),
  isPro: z.boolean(),
  accessLevel: z.enum(["public", "club", "pro"]).optional(),
  prefermentType: z.string().max(80).nullable(),
  prefermentFlourPct: z.number().min(0).max(100).nullable(),
  prefermentHydrationPct: z.number().min(0).max(100).nullable(),
  prefermentYeastPct: z.number().min(0).max(100).nullable(),
  starterHydrationPct: z.number().min(0).max(100).nullable(),
  proNotesFa: z.string().max(4000).nullable(),
  proNotesEn: z.string().max(4000).nullable(),
  steps: z.array(stepBlock).max(60),
  formula: z.array(formulaRow).max(60),
  // UNIFIED QUANTITY MODEL — optional; omitted = unchanged (legacy safe)
  measureMode: z.enum(MEASURE_MODE_ENUM).optional(),
  ratioLabel: z.string().trim().max(30).nullable().optional(),
  relatedArticleIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedProductIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string; variation: string }> },
) {
  const { id: recipeRef, variation: variationSlug } = await params;
  const guard = await requireRecipeAuthor(recipeRef);
  if (!guard.ok) return guard.res;
  const found = await getAdminVariationForEdit(recipeRef, variationSlug);
  if (!found) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = editSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    if (!guard.creatorOnly && parsed.data.authorId) {
      const authors = await listAuthors();
      if (!authors.some((author) => author.id === parsed.data.authorId)) {
        return NextResponse.json({ error: "invalid_input" }, { status: 400 });
      }
    }
    let normalizedVideoUrl: string | null | undefined;
    if (parsed.data.videoUrl !== undefined) {
      const rawUrl = parsed.data.videoUrl?.trim() ?? "";
      if (!rawUrl) {
        normalizedVideoUrl = null;
      } else {
        const safe = safeExternalUrl(rawUrl);
        if (!safe) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
        normalizedVideoUrl = safe;
      }
    }
    const update = {
      ...parsed.data,
      ...(normalizedVideoUrl !== undefined ? { videoUrl: normalizedVideoUrl } : {}),
      authorId: guard.creatorOnly ? guard.userId : parsed.data.authorId,
      published: guard.creatorOnly ? found.variation.published : parsed.data.published,
      isPro: guard.creatorOnly ? found.variation.isPro : parsed.data.isPro,
      accessLevel: guard.creatorOnly ? found.variation.accessLevel : (parsed.data.accessLevel ?? (parsed.data.isPro ? "club" : "public")),
      reapproveOnEdit: guard.creatorOnly,
    };
    await updateAdminVariationFull(found.variation.id, update);
    revalidateContent({ tags: [] });

    return NextResponse.json({
      variation: {
        id: found.variation.id,
        slug: found.variation.slug,
        recipeSlug: found.recipe.slug,
        published: update.published,
      },
    });
  } catch (error) {
    console.error("[api/admin/recipes/[id]/[variation]/edit PUT]", error);
    if (error instanceof Error && error.message === "publish_incomplete") {
      return NextResponse.json({ error: "publish_incomplete" }, { status: 409 });
    }
    if ((error as { code?: string }).code === "P2025") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; variation: string }> }
) {
  const { id: recipeRef, variation: variationSlug } = await params;
  const guard = await requireRecipeAuthor(recipeRef);
  if (!guard.ok) return guard.res;

  const recipe = await db.recipe.findFirst({
    where: {
      OR: [{ id: recipeRef }, { slug: recipeRef }],
    },
    include: { tags: true },
  });

  if (!recipe) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const variation = await db.recipeVariation.findFirst({
    where: {
      recipeId: recipe.id,
      slug: variationSlug,
    },
  });

  if (!variation) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  const variationCount = await db.recipeVariation.count({
    where: { recipeId: recipe.id },
  });

  if (variationCount <= 1) {
    return NextResponse.json(
      { error: "cannot_delete_last_variation" },
      { status: 400 }
    );
  }

  const deleted = await deleteVariation(variation.id, guard.creatorOnly);
  if (!deleted) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const tagSlugs = recipe.tags.map((t) => t.slug);
  await revalidateContent({ tags: tagSlugs });

  return NextResponse.json({
    success: true,
    message: "Variation deleted successfully",
  });
}
