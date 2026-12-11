import type { Metadata } from "next";
import { cache, Suspense } from "react";
import { notFound } from "next/navigation";
import { UI, getTags } from "@/data";
import { buildPublicSiteShellSnapshot } from "@/lib/site-content";
import { TagsScreen } from "@/screens/tags-screen";
import { buildBreadcrumbJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

/**
 * /tags/:slug — aggregated page for ONE registry tag, real server route (R2 Batch B).
 */
export const revalidate = 60;

const getTagBundle = cache(async (slug: string) => {
  const snapshot = await buildPublicSiteShellSnapshot();
  const tag = snapshot.tags.find((item) => item.slug === slug);
  if (!tag) return null;
  const recipes = snapshot.recipes.filter((r) => r.tags.includes(slug));
  const articles = snapshot.articles
    .filter((a) => a.tags.includes(slug))
    .sort((a, b) => b.publish_date.localeCompare(a.publish_date));
  const products = snapshot.products.filter((p) => p.published && p.tags.includes(slug));
  return { tag, taggables: { recipes, articles, products } };
});

export async function generateStaticParams() {
  return (await getTags()).map((tag) => ({ slug: tag.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const bundle = await getTagBundle(slug);
  if (!bundle) notFound(); // R4c-1: real 404 status; design lives in not-found.tsx
  const { tag, taggables } = bundle;
  const totalCount =
    taggables.recipes.length + taggables.articles.length + taggables.products.length;
  const ui = UI.tags as Record<string, string>;
  return buildPageMetadata({
    title: `#${tag.name_fa}`,
    description:
      totalCount > 0
        ? `محتوای مرتبط با برچسب ${tag.name_fa} در بایت — دستور پخت‌ها، یادداشت‌ها و محصولات منتخب.`
        : ui.sub_fa ?? ui.sub_en,
    canonical: totalCount > 0 ? `/tags/${tag.slug}` : null,
    // Exclude 0-item thin tag pages from Google's index until content is tagged.
    noIndex: totalCount === 0,
  });
}

export default async function TagPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bundle = await getTagBundle(slug);
  if (!bundle) notFound(); // R4c-1: real 404 status
  const { tag, taggables } = bundle;

  const items = [
    ...taggables.recipes.map((r) => `https://byte.food/recipes/${r.slug}`),
    ...taggables.articles.map((a) => `https://byte.food/log/${a.slug}`),
    ...taggables.products.map((p) => `https://byte.food/shop/${p.slug}`),
  ];
  const collectionLd =
    items.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: `#${tag.name_fa}`,
          url: `https://byte.food/tags/${tag.slug}`,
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
        }
      : null;
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "برچسب‌ها", url: "/tags" },
      { name: `#${tag.name_fa}`, url: `/tags/${tag.slug}` },
    ],
    "https://byte.food",
  );

  return (
    <>
      {collectionLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionLd) }} />
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <Suspense fallback={<div aria-busy="true" className="min-h-[55vh] flex-1 bg-cream" />}>
        <TagsScreen slug={slug} />
      </Suspense>
    </>
  );
}
