import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { catalogSnapshot } from "@/data/catalog-snapshot";
import { buildSiteSnapshot } from "@/lib/site-content";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";
import { verticalPageHref } from "@/lib/vertical-routes";
import { VerticalScreen } from "@/screens/vertical-screen";
import { listPublicPlaylists } from "@/lib/repositories/playlists";

const SITE_URL = "https://byte.food";

/** Public landing page for one food world; refreshed with the shared catalog ISR. */
export const revalidate = 60;

export async function generateStaticParams() {
  const snapshot = await buildSiteSnapshot();
  return snapshot.verticals.map((vertical) => ({ slug: vertical.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await buildSiteSnapshot();
  const vertical = snapshot.verticals.find((item) => item.id === slug);
  if (!vertical) notFound();

  const title = `${vertical.name_fa} | ${vertical.name_en}`;
  const rawSub = vertical.subtitle_fa?.trim() || vertical.tagline_fa?.trim() || "";
  const description =
    rawSub.length >= 50
      ? rawSub
      : `${rawSub ? `${rawSub} — ` : ""}دستورهای پخت، یادداشت‌ها، ابزارها و محصولات تخصصی دنیای ${vertical.name_fa} در بایت.`;
  return buildPageMetadata({
    title,
    description,
    canonical: verticalPageHref(vertical.id),
  });
}

export default async function VerticalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [snapshot, playlists] = await Promise.all([buildSiteSnapshot(), listPublicPlaylists("vertical", slug)]);
  const vertical = snapshot.verticals.find((item) => item.id === slug);
  if (!vertical) notFound();

  const content = catalogSnapshot(snapshot);
  const recipes = content.recipes.filter((recipe) => recipe.vertical === slug || recipe.secondary_verticals?.includes(slug));
  const articles = content.articles.filter((article) => article.vertical === slug);
  const products = content.products.filter((product) => product.published && product.vertical === slug);
  const listItems = [
    ...recipes.slice(0, 10).map((recipe) => ({ name: recipe.title_fa, url: `/recipes/${recipe.slug}`, image: recipe.image })),
    ...articles.slice(0, 10).map((article) => ({ name: article.title_fa, url: `/log/${article.slug}`, image: article.cover })),
    ...products.slice(0, 10).map((product) => ({ name: product.name_fa, url: `/shop/${product.slug}`, image: product.image })),
  ];
  const collectionLd = buildItemListJsonLd(listItems, SITE_URL, { name: `${vertical.name_fa} — BYTE` });
  const pageLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: `${vertical.name_fa} — BYTE`,
    description: vertical.subtitle_fa?.trim() || vertical.tagline_fa,
    url: `${SITE_URL}${verticalPageHref(vertical.id)}`,
    inLanguage: ["fa", "en"],
    ...(collectionLd ? { mainEntity: collectionLd } : {}),
  };
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: vertical.name_fa, url: verticalPageHref(vertical.id) },
    ],
    SITE_URL,
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <VerticalScreen vertical={vertical} playlists={playlists} />
    </>
  );
}
