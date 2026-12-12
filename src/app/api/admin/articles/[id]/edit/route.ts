import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import { TakeawayRowSchema, pruneEmptyRows } from "@/lib/schemas/content-json";
import {
  articleTextToBlocks,
  getAdminArticleByRef,
  updateAdminArticle,
  type ArticleUpdateData,
} from "@/lib/repositories/articles";
import { listAuthors } from "@/lib/repositories/users";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * PUT /api/admin/articles/[id]/edit (B2) — simple-article-editor save.
 *
 * The [id] dynamic segment name is forced by the pre-existing sibling
 * /api/admin/articles/[id] routes (Next.js forbids two different dynamic
 * names at the same level); the VALUE this route receives is the article
 * SLUG (cuid ids resolve too via getAdminArticleByRef). The slug itself
 * is NOT an accepted field — the URL identifier cannot change here.
 *
 * Guard: requirePanel() — session identity + LIVE panel role + session
 * version (same pattern as every other admin API).
 *
 * Body: plain-text editor payload. bodyFa/bodyEn arrive as plain text and
 * are converted to the stored paragraph/image block model server-side.
 * titleFa/titleEn required.
 *
 * After a successful write the established revalidateContent() engine
 * purges the full public content surface, scoped to the article's tags.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found | server_error
 */

/* H2 — takeaway rows come from THE registry (shared with the read
   sanitizers); blank rows pruned pre-parse, malformed rows → 400 + index. */
const takeawayRow = TakeawayRowSchema;

const editSchema = z.object({
  titleFa: z.string().trim().min(2).max(160),
  titleEn: z.string().trim().min(2).max(160),
  excerptFa: z.string().max(2000),
  excerptEn: z.string().max(2000),
  bodyFa: z.string().max(60_000),
  bodyEn: z.string().max(60_000),
  cover: z.string().max(500),
  publishDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "invalid_date"),
  /* U — publish moved to the shared EditorShell header; the island no
     longer sends it. Optional = leave the stored value untouched. */
  published: z.boolean().optional(),
  isPro: z.boolean(),
  accessLevel: z.enum(["public", "club", "pro"]),
  isSample: z.boolean(),
  authorId: z.string().min(1).max(64).nullable(),
  verticalId: z.string().min(1).max(80),
  tagSlugs: z.array(z.string().min(1).max(80)).max(30),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  relatedRecipeIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  relatedArticleIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  relatedProductIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  /* T1 — rich content (null clears → Prisma.DbNull in the repo layer) */
  takeawaysJson: z.array(takeawayRow).max(20).nullable(),
  seriesName: z.string().max(160).nullable(),
  seriesPosition: z.number().int().min(1).max(999).nullable(),
  metaTitleFa: z.string().max(200).nullable(),
  metaTitleEn: z.string().max(200).nullable(),
  metaDescriptionFa: z.string().max(400).nullable(),
  metaDescriptionEn: z.string().max(400).nullable(),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;

  const { id: ref } = await params;
  const article = await getAdminArticleByRef(ref);
  if (!article) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  /* H2 — blank takeaway rows are a no-op, never a save-blocker. */
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const b = body as Record<string, unknown>;
    if (Array.isArray(b.takeawaysJson)) b.takeawaysJson = pruneEmptyRows(b.takeawaysJson);
  }

  const parsed = editSchema.safeParse(body);
  if (!parsed.success) {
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

    // C1 — validate the author linkage against authorable users (a bogus
    // id would otherwise surface as an FK 500)
    if (d.authorId) {
      const authors = await listAuthors();
      if (!authors.some((a) => a.id === d.authorId)) {
        return NextResponse.json({ error: "invalid_input" }, { status: 400 });
      }
    }

    const data: ArticleUpdateData = {
      titleFa: d.titleFa,
      titleEn: d.titleEn,
      excerptFa: d.excerptFa,
      excerptEn: d.excerptEn,
      bodyFa: articleTextToBlocks(d.bodyFa),
      bodyEn: articleTextToBlocks(d.bodyEn),
      cover: d.cover,
      verticalId: d.verticalId,
      tagSlugs: d.tagSlugs,
      ...(d.relatedToolIds !== undefined ? { relatedToolIds: d.relatedToolIds } : {}),
      ...(d.relatedRecipeIds !== undefined ? { relatedRecipeIds: d.relatedRecipeIds } : {}),
      ...(d.relatedArticleIds !== undefined ? { relatedArticleIds: d.relatedArticleIds } : {}),
      ...(d.relatedProductIds !== undefined ? { relatedProductIds: d.relatedProductIds } : {}),
      publishDate: d.publishDate,
      isPro: d.isPro,
      accessLevel: d.accessLevel,
      isSample: d.isSample,
      published: d.published,
      authorId: d.authorId,
      metaTitleFa: d.metaTitleFa,
      metaTitleEn: d.metaTitleEn,
      metaDescriptionFa: d.metaDescriptionFa,
      metaDescriptionEn: d.metaDescriptionEn,
      takeawaysJson: d.takeawaysJson,
      seriesName: d.seriesName,
      seriesPosition: d.seriesPosition,
    };

    await updateAdminArticle(article.id, data);
    revalidateContent({ tags: d.tagSlugs });

    return NextResponse.json({
      article: {
        id: article.id,
        slug: article.slug,
        published: d.published,
      },
    });
  } catch (error) {
    console.error("[api/admin/articles/[id]/edit PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
