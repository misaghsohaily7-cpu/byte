import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  getAdminRecipeByRef,
  updateAdminRecipe,
} from "@/lib/repositories/recipes";
import { listAuthors } from "@/lib/repositories/users";
import { revalidateContent } from "@/lib/revalidate-content";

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
 */

const storyText = z.string().max(60_000);

/* PHASE 1.2 — repeater row shapes (open text/number slots; the UI owns
   the semantics). Empty-string optionals normalize to null. */
const nutritionRow = z.object({
  label: z.string().max(120),
  amount: z.string().max(40),
  unit: z.string().max(40),
  dailyValue: z.string().max(40).optional().nullable(),
});
const equipmentRow = z.object({
  name: z.string().max(200),
  link: z.string().max(500).optional().nullable(),
  image: z.string().max(500).optional().nullable(),
});
const tipRow = z.object({
  text_fa: z.string().max(2000),
  text_en: z.string().max(2000),
  is_pro_tip: z.boolean().optional(),
});

/* T1 — rich-content shapes (mirrors the PHASE 1.2 repeater conventions:
   per-row validation, unknown keys stripped, null clears the field). */
const faqRow = z.object({
  q_fa: z.string().max(500),
  q_en: z.string().max(500),
  a_fa: z.string().max(4000),
  a_en: z.string().max(4000),
});
const scheduleRow = z.object({
  title_fa: z.string().max(200),
  title_en: z.string().max(200),
  desc_fa: z.string().max(2000).optional().nullable(),
  desc_en: z.string().max(2000).optional().nullable(),
});
const careShape = z
  .object({
    storage_fa: z.string().max(2000).optional().nullable(),
    storage_en: z.string().max(2000).optional().nullable(),
    reheat_fa: z.string().max(2000).optional().nullable(),
    reheat_en: z.string().max(2000).optional().nullable(),
    freeze_fa: z.string().max(2000).optional().nullable(),
    freeze_en: z.string().max(2000).optional().nullable(),
  })
  .nullable();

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
  prepMin: z.number().int().min(0).max(10_000),
  cookMin: z.number().int().min(0).max(10_000),
  featured: z.boolean(),
  /* U — publish moved to the shared EditorShell header; the family island
     no longer sends it. Optional = leave the stored value untouched. */
  published: z.boolean().optional(),
  isPro: z.boolean(),
  authorId: z.string().min(1).max(64).nullable(),
  verticalId: z.string().min(1).max(80),
  category: z.string().max(200).nullable(),
  tagSlugs: z.array(z.string().min(1).max(80)).max(30),
  /* PHASE 1.2 — extended fields. Arrays validated per-row; null clears. */
  servings: z.number().int().min(1).max(99).default(4),
  nutritionJson: z.array(nutritionRow).max(40).nullable(),
  equipmentJson: z.array(equipmentRow).max(40).nullable(),
  tipsJson: z.array(tipRow).max(40).nullable(),
  /* T1 — rich content. TIMES/MEDIA/STORY scalars; CARE/SCHEDULE/FAQ JSON
     (null clears → Prisma.DbNull in the repo layer). */
  restMin: z.number().int().min(0).max(10_000).nullable(),
  videoUrl: z.string().max(500).nullable(),
  safetyFa: z.string().max(4000).nullable(),
  safetyEn: z.string().max(4000).nullable(),
  whyWorksFa: z.string().max(8000).nullable(),
  whyWorksEn: z.string().max(8000).nullable(),
  careJson: careShape,
  scheduleJson: z.array(scheduleRow).max(20).nullable(),
  faqJson: z.array(faqRow).max(20).nullable(),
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
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const { id: ref } = await params;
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
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const { id: ref } = await params;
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

  const parsed = editSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const d = parsed.data;

    // C1 — validate the author linkage against authorable users
    if (d.authorId) {
      const authors = await listAuthors();
      if (!authors.some((a) => a.id === d.authorId)) {
        return NextResponse.json({ error: "invalid_input" }, { status: 400 });
      }
    }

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
        featured: d.featured,
        published: d.published,
        isPro: d.isPro,
        authorId: d.authorId,
        verticalId: d.verticalId,
        category: d.category,
        tagSlugs: d.tagSlugs,
        servings: d.servings,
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
      },
      seo: {
        metaTitleFa: d.metaTitleFa,
        metaTitleEn: d.metaTitleEn,
        metaDescriptionFa: d.metaDescriptionFa,
        metaDescriptionEn: d.metaDescriptionEn,
      },
    });
    revalidateContent({ tags: d.tagSlugs });

    return NextResponse.json({
      recipe: {
        id: recipe.id,
        slug: recipe.slug,
        published: d.published,
      },
    });
  } catch (error) {
    console.error("[api/admin/recipes/[id]/edit PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
