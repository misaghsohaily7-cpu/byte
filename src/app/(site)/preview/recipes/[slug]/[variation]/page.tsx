import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import { buildPreviewSnapshot } from "@/data";
import { ContentProvider } from "@/data/client";
import { resolvePreviewViewer } from "@/lib/preview-guard";
import { previewVariationHref } from "@/lib/editor/preview-access";
import { PreviewBanner } from "@/components/recipe/preview-banner";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { VariationScreen } from "@/screens/variation-screen";

/**
 * /preview/recipes/:slug/:variation — Rail E8 editor DRAFT VARIATION preview.
 * Same rules + same draft-swapped snapshot as the family preview; the
 * variation must exist in the DRAFT (else 404). The screenshot-style
 * consistency comes from reusing VariationScreen + the public chrome.
 */
export const dynamic = "force-dynamic";

const readPreviewViewer = cache(resolvePreviewViewer);
const readPreviewSnapshot = cache(buildPreviewSnapshot);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; variation: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const viewer = await readPreviewViewer(slug);
  if (viewer.access !== "allow") return { title: "پیش‌نمایش", robots: { index: false, follow: false } };
  const preview = await readPreviewSnapshot(slug);
  return {
    title: preview ? `پیش‌نمایش — ${preview.draft.title_fa}` : "پیش‌نمایش",
    robots: { index: false, follow: false },
  };
}

export default async function VariationPreviewPage({
  params,
}: {
  params: Promise<{ slug: string; variation: string }>;
}) {
  const { slug, variation } = await params;

  const viewer = await readPreviewViewer(slug);
  if (viewer.access === "login") {
    redirect(`/admin/login?next=${encodeURIComponent(previewVariationHref(slug, variation))}`);
  }
  if (viewer.access === "not_found") notFound();
  if (viewer.access === "forbidden") {
    return <AdminForbidden page="preview" role={viewer.role} />;
  }

  const preview = await readPreviewSnapshot(slug);
  if (!preview) notFound();
  const exists = preview.draft.variations.some((v) => v.slug === variation);
  if (!exists) notFound();

  return (
    <ContentProvider content={preview.snapshot}>
      <PreviewBanner slug={slug} />
      <Suspense
        fallback={
          <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
            <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
              LOADING…
            </p>
          </div>
        }
      >
        <VariationScreen slug={slug} variation={variation} />
      </Suspense>
    </ContentProvider>
  );
}
