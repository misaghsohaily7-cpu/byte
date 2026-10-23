import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getArticleBySlug, getArticleSeoContext, getArticles } from "@/data";
import { ArticleScreen } from "@/screens/article-screen";
import { ArticleContentProvider } from "@/data/client";
import { buildArticleJsonLd, buildBreadcrumbJsonLd , serializeJsonLd } from "@/lib/seo/jsonld";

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
  const article = await getArticleBySlug(slug);
  if (!article) notFound(); // R4c-1: real 404 status
  return {
    title: article.title_fa,
    description: article.excerpt_fa,
    alternates: { canonical: `/log/${article.slug}` },
    openGraph: {
      title: `${article.title_fa} | BYTE`,
      description: article.excerpt_fa,
      url: `/log/${article.slug}`,
      images: [{ url: article.cover, alt: article.title_fa }],
    },
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getArticleBySlug(slug);
  if (!article) notFound(); // R4c-1: real 404 status

  /* SEO1b — Article JSON-LD + BreadcrumbList through the single
     @/lib/seo/jsonld source (ARCHITECTURE §11). Author is the real public
     attribution when present, else the BYTE Organization; NO aggregateRating
     or reviewCount is ever emitted (none exist yet). */
  const seo = await getArticleSeoContext(slug);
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
      <ArticleContentProvider article={article}>
        <ArticleScreen slug={slug} />
      </ArticleContentProvider>
    </>
  );
}
