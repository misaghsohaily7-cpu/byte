import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getArticleSeoContext, getArticles } from "@/data";
import { getSiteArticle } from "@/lib/site-content";
import { listActiveAdsForSlots } from "@/lib/repositories/ads";
import { listPublicPlaylistsForArticle } from "@/lib/repositories/playlists";
import { ArticleScreen } from "@/screens/article-screen";
import { ArticleContentProvider } from "@/data/client";
import { ViewTracker } from "@/components/analytics/view-tracker";
import { buildArticleJsonLd, buildBreadcrumbJsonLd , serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

/** SEO1b — canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

/**
 * /log/:slug — a single LOG note, real server route (R2 Batch B).
 * generateStaticParams + ISR (revalidate: 60). Per-article metadata and
 * the Article JSON-LD are rendered SERVER-SIDE (crawler-visible without
 * JS). The interactive body stays the client screen (reading progress,
 * copy-link share, language).
 */
export const revalidate = 60;

export async function generateStaticParams() {
  return (await getArticles()).map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getSiteArticle(slug);
  if (!article) notFound(); // R4c-1: real 404 status; design lives in not-found.tsx
  return buildPageMetadata({
    title: article.meta_title_fa ?? article.title_fa,
    description: article.meta_description_fa ?? article.excerpt_fa,
    fallbackDescription: `${article.title_fa} — یادداشت و بررسی تخصصی در مجله بایت.`,
    canonical: `/log/${article.slug}`,
    image: article.cover,
    imageAlt: article.title_fa,
    ogType: "article",
  });
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  /* SEO1b — Article JSON-LD + BreadcrumbList through the single
     @/lib/seo/jsonld source (ARCHITECTURE §11). Author is the real public
     attribution when present, else the BYTE Organization; NO aggregateRating
     or reviewCount is ever emitted (none exist yet). */
  const [article, seo, ads, memberPlaylists] = await Promise.all([
    getSiteArticle(slug),
    getArticleSeoContext(slug),
    listActiveAdsForSlots(["detail_sidebar"]),
    listPublicPlaylistsForArticle(slug),
  ]);
  if (!article) notFound(); // R4c-1: real 404 status
  const articleLd = seo ? buildArticleJsonLd({ article: seo, lang: "fa", baseUrl: SITE_URL }) : null;
  const breadcrumbLd = seo
    ? buildBreadcrumbJsonLd(
        [
          { name: "خانه", url: "/" },
          { name: "یادداشت‌ها", url: "/log" },
          { name: seo.title_fa, url: `/log/${seo.slug}` },
        ],
        SITE_URL,
      )
    : null;

  return (
    <>
      {articleLd && Object.keys(articleLd).length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleLd) }} />
      )}
      {breadcrumbLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      )}
      <ViewTracker entityType="article" entityId={article.id || article.slug} />
      <ArticleContentProvider article={article}>
        <ArticleScreen
          slug={slug}
          sidebarAd={ads.detail_sidebar[0] ?? null}
          memberPlaylists={memberPlaylists}
        />
      </ArticleContentProvider>
    </>
  );
}
