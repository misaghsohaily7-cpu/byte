import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecipeAuthor } from "@/lib/admin-guard";
import {
  BakingProfileSchema,
  BrewParamsSchema,
  GuidedStepSchema,
  ServeParamsSchema,
  SubstitutionRowSchema,
  TempGuideRowSchema,
  TroubleshootRowSchema,
  pruneEmptyParams,
  pruneEmptyRows,
} from "@/lib/schemas/content-json";
import {
  deleteAdminRecipe,
  getAdminRecipe,
  updateAdminRecipe,
  type AdminStepBlock,
  type RecipeSeoFields,
  type RecipeUpdateBase,
  type VariationMetaUpdate,
} from "@/lib/repositories/recipes";
import {
  revalidateContent,
  revalidateRecipeSelf,
} from "@/lib/revalidate-content";
import { isSafeMediaUrl } from "@/lib/safe-media-url";

/**
 * /api/admin/recipes/[id] (R4b-1) — panel-role gated.
 *  GET    → full editor payload (1 query: recipe+variations+items+registry join)
 *  PATCH  → { base?, seo?, variations?: [meta + steps] }  — NEVER touches
 *           publish states (those live in /publish) or formula rows (PUT
 *           /variations/[vid]/formula). Autosave and explicit save share
 *           this endpoint (autosave simply omits formula rows).
 *  DELETE → cascade delete + revalidate sweep
 */

const stepSchema = GuidedStepSchema;

const baseSchema = z.object({
  titleFa: z.string().trim().min(2).max(120).optional(),
  titleEn: z.string().trim().min(2).max(120).optional(),
  descriptionFa: z.string().max(2000).optional(),
  descriptionEn: z.string().max(2000).optional(),
  storyFa: z.array(z.string().max(8000)).max(30).optional(),
  storyEn: z.array(z.string().max(8000)).max(30).optional(),
  image: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || isSafeMediaUrl(v), "invalid_media_url")
    .optional(),
  verticalId: z.string().min(1).optional(),
  secondaryVerticalIds: z.array(z.string().min(1).max(80)).max(20).optional(),
  category: z.string().max(300).nullable().optional(),
  difficulty: z.string().max(20).optional(),
  /* H2 — minutes 0–600 (DB max is 45/25); related-id elements bounded */
  prepMin: z.number().int().min(0).max(600).optional(),
  cookMin: z.number().int().min(0).max(600).optional(),
  featured: z.boolean().optional(),
  isPro: z.boolean().optional(),
  accessLevel: z.enum(["public", "club", "pro"]).optional(),
  tagSlugs: z.array(z.string().max(80)).max(30).optional(),
  relatedRecipeIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedArticleIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedProductIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  slug: z.string().max(80).optional(),
  /* R1/P3 — the vertical-builder columns ride THIS API too (optional:
     the autosave island omits them, so existing saves are untouched).
     Same registry schemas as the family PUT → same 400 semantics. */
  troubleshootingJson: z.array(TroubleshootRowSchema).max(30).nullable().optional(),
  tempGuideJson: z.array(TempGuideRowSchema).max(30).nullable().optional(),
  substitutionsJson: z.array(SubstitutionRowSchema).max(30).nullable().optional(),
  brewParamsJson: BrewParamsSchema.nullable().optional(),
  serveParamsJson: ServeParamsSchema.nullable().optional(),
});

const seoSchema = z.object({
  metaTitleFa: z.string().max(200).nullable().optional(),
  metaTitleEn: z.string().max(200).nullable().optional(),
  metaDescriptionFa: z.string().max(400).nullable().optional(),
  metaDescriptionEn: z.string().max(400).nullable().optional(),
});

const variationSchema = z.object({
  servings: z.number().int().min(1).max(9999).nullable().optional(),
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
  accessLevel: z.enum(["public", "club", "pro"]).optional(),
  proNotesFa: z.string().max(4000).nullable().optional(),
  proNotesEn: z.string().max(4000).nullable().optional(),
  prefermentType: z.string().max(40).nullable().optional(),
  prefermentFlourPct: z.number().min(0).max(100).nullable().optional(),
  prefermentHydrationPct: z.number().min(0).max(200).nullable().optional(),
  prefermentYeastPct: z.number().min(0).max(100).nullable().optional(),
  starterHydrationPct: z.number().min(0).max(200).nullable().optional(),
  topping: z.unknown().nullable().optional(),
  bakingProfile: BakingProfileSchema.nullable().optional(),
  steps: z.array(stepSchema).max(60).optional(),
  relatedArticleIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedProductIds: z.array(z.string().min(1).max(64)).max(50).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
});

const patchSchema = z.object({
  base: baseSchema.optional(),
  seo: seoSchema.optional(),
  variations: z.array(variationSchema).max(30).optional(),
  /* Rail F1 — "autosave" marks the 15s draft island save: the handler then
     revalidates ONLY the recipe's own pages instead of the full content
     sweep (a 15-path storm every 15 seconds while a draft was being typed).
     Explicit saves and any other caller behave exactly as before. */
  scope: z.enum(["autosave", "full"]).optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const guard = await requireRecipeAuthor(id);
  if (!guard.ok) return guard.res;
  const recipe = await getAdminRecipe(id);
  if (!recipe) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ recipe });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const guard = await requireRecipeAuthor(id);
  if (!guard.ok) return guard.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  /* I2 — an influencer can never (re)assign authorship: the author is THEM.
     Strip any authorId from the base payload (defence in depth). */
  if (guard.creatorOnly && body && typeof body === "object") {
    const base = (body as Record<string, unknown>).base;
    if (base && typeof base === "object" && !Array.isArray(base)) {
      const b = base as Record<string, unknown>;
      delete b.authorId;
      delete b.featured;
      delete b.isPro;
      delete b.accessLevel;
    }
    const variations = (body as Record<string, unknown>).variations;
    if (Array.isArray(variations)) {
      for (const variation of variations) {
        if (!variation || typeof variation !== "object" || Array.isArray(variation)) continue;
        delete (variation as Record<string, unknown>).published;
        delete (variation as Record<string, unknown>).isPro;
        delete (variation as Record<string, unknown>).accessLevel;
      }
    }
  }
  /* R1/P3 — blank builder rows are no-ops, not save-blockers (registry
     prune, same discipline as the family PUT). */
  if (body && typeof body === "object") {
    const base = (body as Record<string, unknown>).base;
    if (base && typeof base === "object" && !Array.isArray(base)) {
      const b = base as Record<string, unknown>;
      for (const key of ["troubleshootingJson", "tempGuideJson", "substitutionsJson"]) {
        if (Array.isArray(b[key])) b[key] = pruneEmptyRows(b[key]);
      }
      for (const key of ["brewParamsJson", "serveParamsJson"]) {
        if (b[key] !== undefined) b[key] = pruneEmptyParams(b[key]);
      }
    }
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    // R1/P3 — 400 points at the offending builder row (field + index)
    const rowIssue = parsed.error.issues.find((i) => i.path[0] === "base" && i.path.length >= 3);
    if (rowIssue) {
      return NextResponse.json(
        { error: "invalid_input", field: String(rowIssue.path[1]), index: rowIssue.path[2] },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    await updateAdminRecipe(id, {
      base: parsed.data.base as RecipeUpdateBase | undefined,
      seo: parsed.data.seo as RecipeSeoFields | undefined,
      variations: parsed.data.variations as VariationMetaUpdate[] | undefined,
      reapproveOnEdit: guard.creatorOnly,
    });
    if (parsed.data.scope === "autosave") {
      // Rail F1 — mid-typing draft save: revalidate ONLY this recipe's own
      // pages; listings stay on the ISR 60s fallback. Slug changes ride the
      // EXPLICIT save (full sweep below), never the autosave path.
      const slug = parsed.data.base?.slug?.trim();
      const variationSlugs = (parsed.data.variations ?? [])
        .map((v) => v.slug?.trim())
        .filter((s): s is string => typeof s === "string" && s.length > 0);
      revalidateRecipeSelf(slug ?? "", variationSlugs);
    } else {
      // base renames / tag changes affect lists + detail pages
      revalidateContent();
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as Error).message === "invalid_vertical") return NextResponse.json({ error: "invalid_input", field: "secondaryVerticalIds" }, { status: 400 });
    if ((error as Error).message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    if ((error as Error).message === "publish_incomplete") {
      return NextResponse.json({ error: "publish_incomplete" }, { status: 409 });
    }
    if ((error as Error).message === "foreign_variation") {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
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
  const { id } = await params;
  const guard = await requireRecipeAuthor(id);
  if (!guard.ok) return guard.res;
  const ok = await deleteAdminRecipe(id, guard.userId);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

// keep the type import honest for tooling
export type _Step = AdminStepBlock;
