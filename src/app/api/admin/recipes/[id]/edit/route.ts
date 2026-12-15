import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRecipeAuthor } from "@/lib/admin-guard";
import { isSafeExternalUrl } from "@/lib/safe-external-url";
import {
  BrewParamsSchema,
  CareBlocksSchema,
  EquipmentRowSchema,
  FaqRowSchema,
  NutritionRowSchema,
  ScheduleRowSchema,
  ServeParamsSchema,
  SubstitutionRowSchema,
  TempGuideRowSchema,
  TipRowSchema,
  TroubleshootRowSchema,
  pruneEmptyBlocks,
  pruneEmptyParams,
  pruneEmptyRows,
} from "@/lib/schemas/content-json";
import {
  getAdminRecipeByRef,
  updateAdminRecipe,
} from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";
import { setRecipeCalorieOverride } from "@/lib/nutrition-policy";

/**
 * PUT /api/admin/recipes/[id]/edit (B3) — simple recipe-family editor save.
 *
 * The [id] dynamic segment name is forced by the pre-existing R4b editor
 * routes (Next.js forbids two different dynamic names at the same level);
 * the VALUE this route receives is the recipe SLUG (cuid ids resolve too
 * via getAdminRecipeByRef). The slug itself is NOT an accepted field —
 * the URL identifier cannot change here.
 *
 * GET returns the same editor payload the edit page server-renders
 * (getAdminRecipeByRef) — used by client-side round-trip checks.
 *
 * Guard: requirePanel() — session identity + LIVE panel role + session
 * version (same pattern as every other admin API).
 *
 * storyFa/storyEn arrive as plain text (blank line = new story paragraph)
 * and are converted to the stored string[] server-side. titleFa/titleEn
 * required. Only the master `published` flag is written — per-locale
 * statuses stay owned by the R4b publish engine (B1/B2 convention).
 *
 * PHASE 1.2: accepts the extended recipe fields — servings (default 4) +
 * nutritionJson/equipmentJson/tipsJson repeater arrays (null clears the
 * field). Shapes are validated per-row; unknown extra keys are stripped.
 *
 * After a successful write the established revalidateContent() engine
 * purges the full public content surface, scoped to the recipe's tags.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found | server_error
 *   — invalid_input carries `field` + `index` when a specific JSON row
 *   failed its registry schema (H2).
 */

const storyText = z.string().max(60_000);

/* H2 — repeater/rich-content row shapes come from THE registry
   (src/lib/schemas/content-json.ts): one schema per row, shared with the
   read-side sanitizers. Blank repeater rows are pruned pre-parse (no-op,
   never a save-blocker); content-bearing malformed rows → 400 + row index. */
const nutritionRow = NutritionRowSchema;
const equipmentRow = EquipmentRowSchema;
const tipRow = TipRowSchema;
const faqRow = FaqRowSchema;
const scheduleRow = ScheduleRowSchema;
const careShape = CareBlocksSchema.nullable();

const editSchema = z.object({
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  descriptionFa: z.string().max(2000),
  descriptionEn: z.string().max(2000),
  storyFa: storyText,
  storyEn: storyText,
  image: z.string().max(500),
  /* PHASE 1.2 — legacy easy/medium/advanced stay valid (existing rows +
     public filter); professional added for the new tier. */
  difficulty: z.enum(["easy", "medium", "advanced", "professional"]),
  prepMin: z.number().int().min(0).max(600),
  cookMin: z.number().int().min(0).max(600),
  featured: z.boolean(),
  /* U — publish moved to the shared EditorShell header; the family island
     no longer sends it. Optional = leave the stored value untouched. */
  published: z.boolean().optional(),
  isPro: z.boolean(),
  accessLevel: z.enum(["public", "club", "pro"]).optional(),
  calorieAccess: z.enum(["default", "free", "pro", "hidden"]).optional(),
  authorId: z.string().min(1).max(64).nullable(),
  verticalId: z.string().min(1).max(80),
  secondaryVerticalIds: z.array(z.string().min(1).max(80)).max(20).optional(),
  category: z.string().max(200).nullable(),
  tagSlugs: z.array(z.string().min(1).max(80)).max(30),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  /* PHASE 1.2 — extended fields. Arrays validated per-row; null clears. */
  servings: z.number().int().min(1).max(9999).default(4),
  showFormulaCalculator: z.boolean().optional(),
  nutritionJson: z.array(nutritionRow).max(40).nullable(),
  equipmentJson: z.array(equipmentRow).max(40).nullable(),
  tipsJson: z.array(tipRow).max(40).nullable(),
  /* T1 — rich content. TIMES/MEDIA/STORY scalars; CARE/SCHEDULE/FAQ JSON
     (null clears → Prisma.DbNull in the repo layer). H2: minutes capped
     0–600 (10 h) — no semantic recipe needs more. */
  restMin: z.number().int().min(0).max(600).nullable(),
    videoUrl: z.string().trim().max(500).refine(isSafeExternalUrl, "Must be an absolute HTTP(S) URL").nullable(),
  safetyFa: z.string().max(4000).nullable(),
  safetyEn: z.string().max(4000).nullable(),
  whyWorksFa: z.string().max(8000).nullable(),
  whyWorksEn: z.string().max(8000).nullable(),
  careJson: careShape,
  scheduleJson: z.array(scheduleRow).max(20).nullable(),
  faqJson: z.array(faqRow).max(20).nullable(),
  /* R1/P3 — vertical builders: same registry, same row-index 400. */
  troubleshootingJson: z.array(TroubleshootRowSchema).max(30).nullable(),
  tempGuideJson: z.array(TempGuideRowSchema).max(30).nullable(),
  substitutionsJson: z.array(SubstitutionRowSchema).max(30).nullable(),
  brewParamsJson: BrewParamsSchema.nullable(),
  serveParamsJson: ServeParamsSchema.nullable(),
  metaTitleFa: z.string().max(200).nullable(),
  metaTitleEn: z.string().max(200).nullable(),
  metaDescriptionFa: z.string().max(400).nullable(),
  metaDescriptionEn: z.string().max(400).nullable(),
});

/** plain text → story paragraphs (blank line separates; image lines are not a story concept) */
function storyTextToList(text: string): string[] {
  return text
    .split(/\n{2,}/)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: ref } = await params;
  const guard = await requireRecipeAuthor(ref);
  if (!guard.ok) return guard.res;

  const recipe = await getAdminRecipeByRef(ref);
  if (!recipe) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ recipe });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: ref } = await params;
  const guard = await requireRecipeAuthor(ref);
  if (!guard.ok) return guard.res;

  const recipe = await getAdminRecipeByRef(ref);
  if (!recipe) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  /* H2 — pre-normalization: a repeater row / care block the user left
     completely blank is a no-op, never a save-blocker. Content-bearing
     malformed rows are rejected by the registry schemas below. */
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const b = body as Record<string, unknown>;
    // Legacy editor payloads may include these fields. Publication is owned
    // by the publish endpoints; creator-controlled values are replaced with
    // the server copy before schema parsing.
    delete b.published;
    if (guard.creatorOnly) {
      b.authorId = recipe.authorId;
      b.featured = recipe.featured;
      b.isPro = recipe.isPro;
      b.accessLevel = recipe.accessLevel;
    }
    for (const key of ["nutritionJson", "equipmentJson", "tipsJson", "scheduleJson", "faqJson", "troubleshootingJson", "tempGuideJson", "substitutionsJson"]) {
      if (Array.isArray(b[key])) b[key] = pruneEmptyRows(b[key]);
    }
    if (b.careJson !== undefined) b.careJson = pruneEmptyBlocks(b.careJson);
    /* R1/P3 — brew/serve panels: numbers/bools count as content */
    for (const key of ["brewParamsJson", "serveParamsJson"]) {
      if (b[key] !== undefined) b[key] = pruneEmptyParams(b[key]);
    }
  }

  const parsed = editSchema.safeParse(body);
  if (!parsed.success) {
    // H2 — ops log: which field failed (response contract stays {error})
    console.error(
      `[api/admin/recipes/[id]/edit] invalid_input:`,
      parsed.error.issues.slice(0, 5).map((i) => `${i.path.join(".")}: ${i.message}`),
    );
    // H2 — point at the offending JSON row when the path reaches one
    const rowIssue = parsed.error.issues.find((i) => i.path.length >= 2);
    if (rowIssue) {
      return NextResponse.json(
        { error: "invalid_input", field: String(rowIssue.path[0]), index: rowIssue.path[1] },
        { status: 400 },
      );
    }
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const d = parsed.data;

    await updateAdminRecipe(recipe.id, {
      base: {
        titleFa: d.titleFa,
        titleEn: d.titleEn,
        descriptionFa: d.descriptionFa,
        descriptionEn: d.descriptionEn,
        storyFa: storyTextToList(d.storyFa),
        storyEn: storyTextToList(d.storyEn),
        image: d.image,
        difficulty: d.difficulty,
        prepMin: d.prepMin,
        cookMin: d.cookMin,
        featured: guard.creatorOnly ? recipe.featured : d.featured,
        isPro: guard.creatorOnly ? recipe.isPro : d.isPro,
        accessLevel: guard.creatorOnly ? recipe.accessLevel : (d.accessLevel ?? (d.isPro ? "club" : "public")),
        // This is internal family ownership for creator scoping, not public byline.
        // Public author attribution is stored on RecipeVariation.
        authorId: recipe.authorId,
        verticalId: d.verticalId,
        secondaryVerticalIds: d.secondaryVerticalIds,
        category: d.category,
        tagSlugs: d.tagSlugs,
        ...(d.relatedToolIds !== undefined ? { relatedToolIds: d.relatedToolIds } : {}),
        servings: d.servings,
        ...(d.showFormulaCalculator === undefined ? {} : { showFormulaCalculator: d.showFormulaCalculator }),
        nutritionJson: d.nutritionJson,
        equipmentJson: d.equipmentJson,
        tipsJson: d.tipsJson,
        restMin: d.restMin,
        videoUrl: d.videoUrl,
        safetyFa: d.safetyFa,
        safetyEn: d.safetyEn,
        whyWorksFa: d.whyWorksFa,
        whyWorksEn: d.whyWorksEn,
        careJson: d.careJson,
        scheduleJson: d.scheduleJson,
        faqJson: d.faqJson,
        troubleshootingJson: d.troubleshootingJson,
        tempGuideJson: d.tempGuideJson,
        substitutionsJson: d.substitutionsJson,
        brewParamsJson: d.brewParamsJson,
        serveParamsJson: d.serveParamsJson,
      },
      seo: {
        metaTitleFa: d.metaTitleFa,
        metaTitleEn: d.metaTitleEn,
        metaDescriptionFa: d.metaDescriptionFa,
        metaDescriptionEn: d.metaDescriptionEn,
      },
      reapproveOnEdit: guard.creatorOnly,
    });
    if (!guard.creatorOnly && d.calorieAccess !== undefined) {
      await setRecipeCalorieOverride(recipe.slug, d.calorieAccess);
    }
    revalidateContent({ tags: d.tagSlugs });

    return NextResponse.json({
      recipe: {
        id: recipe.id,
        slug: recipe.slug,
        published: guard.creatorOnly && recipe.published ? false : recipe.published,
      },
    });
  } catch (error) {
    if ((error as Error).message === "invalid_vertical") return NextResponse.json({ error: "invalid_input", field: "secondaryVerticalIds" }, { status: 400 });
    console.error("[api/admin/recipes/[id]/edit PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
