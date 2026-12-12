import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  createAdminArticle,
  listAdminArticles,
} from "@/lib/repositories/articles";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * /api/admin/articles (R4b-2) — panel gated.
 *  GET  ?q=&vertical=&page= → { items, total } (2 queries)
 *  POST → 201 { id, slug } — draft-only create.
 */
export async function GET(request: Request) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  try {
    const url = new URL(request.url);
    const result = await listAdminArticles({
      q: url.searchParams.get("q") ?? undefined,
      verticalId: url.searchParams.get("vertical") ?? undefined,
      tag: url.searchParams.get("tag") ?? undefined,
      page: Number(url.searchParams.get("page") ?? 1) || 1,
      pageSize: [10, 20, 50].includes(Number(url.searchParams.get("pageSize"))) ? Number(url.searchParams.get("pageSize")) : undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("[api/admin/articles GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

const createSchema = z.object({
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  verticalId: z.string().min(1),
  slug: z.string().trim().max(80).optional(),
  tagSlugs: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  articleType: z.string().trim().max(40).optional(),
  isNews: z.boolean().optional(),
  isVideo: z.boolean().optional(),
  videoUrl: z.string().trim().max(600).optional(),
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
    const created = await createAdminArticle(parsed.data);
    revalidateContent();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if ((error as Error).message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    console.error("[api/admin/articles POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
