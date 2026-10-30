import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { buildPreviewSnapshot } from "@/data";
import { ContentProvider } from "@/data/client";
import { getRecipePreviewNutrition } from "@/lib/repositories/nutrition";
import { resolvePreviewViewer } from "@/lib/preview-guard";
import { previewRecipeHref } from "@/lib/editor/preview-access";
import { PreviewBanner } from "@/components/recipe/preview-banner";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { RecipeFamilyScreen } from "@/screens/recipe-family-screen";

/**
 * /preview/recipes/:slug — Rail E8 editor DRAFT PREVIEW.
 *
 * Renders the recipe EXACTLY as the public family page would (same screen,
 * same snapshot shape, same public chrome) but sourced from the CURRENT
 * draft:
 *  - editor+ only (unauthenticated → admin login; other roles → retro 403)
 *  - force-dynamic; the request proxy stamps Cache-Control: no-store +
 *    X-Robots-Tag: noindex on every /preview/* response
 *  - the nested ContentProvider swaps the draft into the public snapshot,
 *    so the client screen reads it from the same store as the public site
 *  - noindex metadata; the sitemap never enumerates /preview
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const viewer = await resolvePreviewViewer(slug);
  if (viewer.access !== "allow") return { title: "پیش‌نمایش", robots: { index: false, follow: false } };
  const preview = await buildPreviewSnapshot(slug);
  return {
    title: preview ? `پیش‌نمایش — ${preview.draft.title_fa}` : "پیش‌نمایش",
    robots: { index: false, follow: false },
  };
}

export default async function RecipePreviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const viewer = await resolvePreviewViewer(slug);
  if (viewer.access === "login") {
    redirect(`/admin/login?next=${encodeURIComponent(previewRecipeHref(slug))}`);
  }
  if (viewer.access === "not_found") notFound();
  if (viewer.access === "forbidden") {
    return <AdminForbidden page="preview" role={viewer.role} />;
  }

  const preview = await buildPreviewSnapshot(slug);
  if (!preview) notFound();

  /* UI5 — draft-tolerant calories so the card renders pre-publish too */
  const computedNutrition = await getRecipePreviewNutrition(slug);

  return (
    <ContentProvider content={preview.snapshot}>
      <PreviewBanner slug={slug} />
      <RecipeFamilyScreen slug={slug} computedNutrition={computedNutrition ?? undefined} />
    </ContentProvider>
  );
}
