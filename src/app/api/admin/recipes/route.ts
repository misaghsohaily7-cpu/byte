import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanelOrCreator } from "@/lib/admin-guard";
import {
  createAdminRecipe,
  createCreatorRecipe,
  listAdminRecipes,
  suggestRecipeSlug,
} from "@/lib/repositories/recipes";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * /api/admin/recipes (R4b-1) — panel-role gated.
 *  GET  ?q=&vertical=&page= → { items, total }  (2 queries)
 *  POST { titleFa, titleEn, verticalId, slug? } → 201 { id, slug }
 *       (draft-only create: published=false, statuses=draft; never public
 *        until an explicit publish action)
 */

const listQuery = z.object({
  q: z.string().optional(),
  vertical: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().refine((value) => [10, 20, 50].includes(value)).optional(),
});

export async function GET(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  try {
    const url = new URL(request.url);
    const parsed = listQuery.safeParse(Object.fromEntries(url.searchParams));
    const p = parsed.success ? parsed.data : {};
    const result = await listAdminRecipes({
      q: p.q,
      verticalId: p.vertical,
      page: p.page,
      pageSize: p.pageSize,
      /* I2 — an influencer only ever lists their OWN recipes */
      ...(guard.creatorOnly ? { authorId: guard.userId } : {}),
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/admin/recipes GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z.object({
  servings: z.number().int().min(1).max(9999).optional(),
  showFormulaCalculator: z.boolean().optional(),
  secondaryVerticalIds: z.array(z.string().min(1).max(80)).max(20).optional(),
  titleFa: z.string().trim().min(2).max(120),
  titleEn: z.string().trim().min(2).max(120),
  verticalId: z.string().min(1),
  slug: z.string().trim().max(80).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  /* I5 — the simplified creator wizard sends the full recipe in one call */
  descriptionFa: z.string().max(2000).optional(),
  descriptionEn: z.string().max(2000).optional(),
  image: z.string().max(500).optional(),
  ingredients: z
    .array(
      z.object({
        ingredientId: z.string().min(1).max(80),
        amount: z.number().positive().max(100_000),
        unit: z.string().min(1).max(20),
      }),
    )
    .max(60)
    .optional(),
  steps: z
    .array(
      z.object({
        text_fa: z.string().trim().min(1).max(4000),
        text_en: z.string().trim().min(1).max(4000),
        image: z.string().max(500).optional(),
      }),
    )
    .max(60)
    .optional(),
});

export async function POST(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const isInfluencer = guard.creatorOnly;
  try {
    /* I5 — the WIZARD path (ingredients present): create the recipe + its
       default variation + ingredient rows transactionally; an influencer's
       submission goes straight to the approval queue. */
    const isWizard = Array.isArray(parsed.data.ingredients) || Array.isArray(parsed.data.steps);
    if (isWizard) {
      const created = await createCreatorRecipe({
        servings: parsed.data.servings,
        showFormulaCalculator: parsed.data.showFormulaCalculator,
        secondaryVerticalIds: parsed.data.secondaryVerticalIds,
        titleFa: parsed.data.titleFa,
        titleEn: parsed.data.titleEn,
        verticalId: parsed.data.verticalId,
        slug: parsed.data.slug,
        relatedToolIds: parsed.data.relatedToolIds,
        authorId: guard.userId,
        descriptionFa: parsed.data.descriptionFa,
        descriptionEn: parsed.data.descriptionEn,
        image: parsed.data.image,
        approvalStatus: isInfluencer ? "pending" : "approved",
        ingredients: parsed.data.ingredients ?? [],
        steps: parsed.data.steps ?? [],
      });
      revalidateContent();
      return NextResponse.json({ ...created }, { status: 201 });
    }
    /* I2 — legacy quick-create: an influencer's recipe is ALWAYS attributed
       to them; editors/admins leave the author unset (assigned in the editor). */
    const created = await createAdminRecipe({
      servings: parsed.data.servings,
      showFormulaCalculator: parsed.data.showFormulaCalculator,
      secondaryVerticalIds: parsed.data.secondaryVerticalIds,
      titleFa: parsed.data.titleFa,
      titleEn: parsed.data.titleEn,
      verticalId: parsed.data.verticalId,
      slug: parsed.data.slug,
      relatedToolIds: parsed.data.relatedToolIds,
      ...(isInfluencer ? { authorId: guard.userId } : {}),
    });
    // new slug pages + lists + sitemap (safe sweep; nothing public yet —
    // the recipe is a draft, but the sitemap/list caches should not hold
    // stale "absence")
    revalidateContent();
    return NextResponse.json({ ...created, suggestedSlug: await suggestRecipeSlug(parsed.data.titleEn) }, { status: 201 });
  } catch (error) {
    if ((error as Error).message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    console.error("[api/admin/recipes POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
