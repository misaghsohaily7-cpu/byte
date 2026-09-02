import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  createAdminRecipe,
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
});

export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    const url = new URL(request.url);
    const parsed = listQuery.safeParse(Object.fromEntries(url.searchParams));
    const p = parsed.success ? parsed.data : {};
    const result = await listAdminRecipes({
      q: p.q,
      verticalId: p.vertical,
      page: p.page,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/admin/recipes GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z.object({
  titleFa: z.string().trim().min(2).max(120),
  titleEn: z.string().trim().min(2).max(120),
  verticalId: z.string().min(1),
  slug: z.string().trim().max(80).optional(),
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
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  try {
    const created = await createAdminRecipe(parsed.data);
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
