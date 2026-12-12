import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePanel } from "@/lib/admin-guard";
import {
  deleteAdminArticle,
  getAdminArticle,
  updateAdminArticle,
  type ArticleUpdateData,
} from "@/lib/repositories/articles";
import { revalidateContent } from "@/lib/revalidate-content";

/**
 * /api/admin/articles/[id] (R4b-2) — GET full / PATCH (autosave + explicit
 * save share it; relatedRecipeIds triggers the BIDIRECTIONAL sync) / DELETE
 * (scrubs reverse links off recipes).
 */

const patchSchema = z.object({
  titleFa: z.string().trim().min(2).max(160).optional(),
  titleEn: z.string().trim().min(2).max(160).optional(),
  slug: z.string().max(80).optional(),
  excerptFa: z.string().max(2000).optional(),
  excerptEn: z.string().max(2000).optional(),
  bodyFa: z
    .array(
      z.union([
        z.object({ type: z.literal("paragraph"), text: z.string().max(12000) }),
        z.object({
          type: z.literal("image"),
          src: z.string().min(1).max(500),
          alt_fa: z.string().max(300).optional(),
          alt_en: z.string().max(300).optional(),
        }),
        z.object({
          type: z.literal("video"),
          url: z.string().min(1).max(600),
          caption_fa: z.string().max(300).optional(),
          caption_en: z.string().max(300).optional(),
        }),
      ]),
    )
    .max(80)
    .optional(),
  bodyEn: z
    .array(
      z.union([
        z.object({ type: z.literal("paragraph"), text: z.string().max(12000) }),
        z.object({
          type: z.literal("image"),
          src: z.string().min(1).max(500),
          alt_fa: z.string().max(300).optional(),
          alt_en: z.string().max(300).optional(),
        }),
        z.object({
          type: z.literal("video"),
          url: z.string().min(1).max(600),
          caption_fa: z.string().max(300).optional(),
          caption_en: z.string().max(300).optional(),
        }),
      ]),
    )
    .max(80)
    .optional(),
  cover: z.string().max(500).optional(),
  verticalId: z.string().min(1).optional(),
  tagSlugs: z.array(z.string().max(80)).max(30).optional(),
  relatedRecipeIds: z.array(z.string().max(80)).max(50).optional(),
  relatedArticleIds: z.array(z.string().max(80)).max(50).optional(),
  relatedProductIds: z.array(z.string().max(80)).max(50).optional(),
  relatedToolIds: z.array(z.string().min(1).max(80)).max(50).optional(),
  publishDate: z.string().optional(),
  isPro: z.boolean().optional(),
  accessLevel: z.enum(["public", "club", "pro"]).optional(),
  isSample: z.boolean().optional(),
  metaTitleFa: z.string().max(200).nullable().optional(),
  metaTitleEn: z.string().max(200).nullable().optional(),
  metaDescriptionFa: z.string().max(400).nullable().optional(),
  metaDescriptionEn: z.string().max(400).nullable().optional(),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requirePanel();
  if (!guard.ok) return guard.res;
  const { id } = await params;
  const article = await getAdminArticle(id);
  if (!article) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ article });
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
    await updateAdminArticle(id, parsed.data as ArticleUpdateData);
    revalidateContent();
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as Error).message === "slug_taken") {
      return NextResponse.json({ error: "slug_taken" }, { status: 409 });
    }
    console.error("[api/admin/articles/[id] PATCH]", error);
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
  const ok = await deleteAdminArticle(id, guard.userId);
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
