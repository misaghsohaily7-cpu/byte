import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { UI, getTagBySlug, getTaggables, getTags } from "@/data";
import { TagsScreen } from "@/screens/tags-screen";
import { serializeJsonLd } from "@/lib/seo/jsonld";

/**
 * /tags/:slug — aggregated page for ONE registry tag, real server route
 * (R2 Batch B). generateStaticParams + ISR (revalidate: 60). Tag metadata
 * and the CollectionPage + ItemList JSON-LD (REAL de-hashed URLs, where
 * the old client version pointed at dead hash-style paths) are
 * rendered SERVER-SIDE. The interactive body stays the client screen.
 */
export const revalidate = 60;

export async function generateStaticParams() {
  return (await getTags()).map((tag) => ({ slug: tag.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tag = await getTagBySlug(slug);
  if (!tag) notFound(); // R4c-1: real 404 status; design lives in not-found.tsx
  const ui = UI.tags as Record<string, string>;
  return {
    title: `#${tag.name_fa}`,
    description: ui.sub_fa ?? ui.sub_en,
    alternates: { canonical: `/tags/${tag.slug}` },
    openGraph: {
      title: `#${tag.name_fa} | BYTE`,
      description: ui.sub_fa ?? ui.sub_en,
      url: `/tags/${tag.slug}`,
    },
  };
}

export default async function TagPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tag = await getTagBySlug(slug);
  if (!tag) notFound(); // R4c-1: real 404 status
  const taggables = await getTaggables(slug);

  /* Server-side CollectionPage JSON-LD — same shape the old client effect
     produced, but with REAL post-migration URLs (the legacy version still
     pointed at byte.food/#/...). */
  const collectionLd = tag
    ? (() => {
        const items = [
          ...taggables.recipes.map((r) => `https://byte.food/recipes/${r.slug}`),
          ...taggables.articles.map((a) => `https://byte.food/log/${a.slug}`),
        ];
        return {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: `#${tag.name_fa}`,
          inLanguage: "fa",
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: items.length,
            itemListElement: items.map((url, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url,
            })),
          },
        };
      })()
    : null;

  return (
    <>
      {collectionLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionLd) }} />
      )}
      <Suspense fallback={<div aria-busy="true" className="min-h-[55vh] flex-1 bg-cream" />}>
        <TagsScreen slug={slug} />
      </Suspense>
    </>
  );
}
