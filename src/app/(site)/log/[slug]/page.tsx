import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getArticleBySlug, getArticles } from "@/data";
import { ArticleScreen } from "@/screens/article-screen";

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

  /* Server-side Article JSON-LD — same shape the old client effect
     produced, now present in the initial HTML. */
  const articleLd = article
    ? {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: article.title_fa,
        description: article.excerpt_fa,
        image: `https://byte.food${article.cover}`,
        datePublished: article.publish_date,
        inLanguage: "fa",
        keywords: article.tags.join(", "),
        author: article.author
          ? {
              "@type": "Person",
              name: article.author.name,
              ...(article.author.title ? { jobTitle: article.author.title } : {}),
              url: `https://byte.food/writers/${article.author.slug}`,
            }
          : { "@type": "Organization", name: "BYTE — Digital Food Culture" },
        publisher: {
          "@type": "Organization",
          name: "BYTE",
          logo: { "@type": "ImageObject", url: "https://byte.food/img/hydration.svg" },
        },
      }
    : null;

  const breadcrumbLd = article
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: "https://byte.food" },
          { "@type": "ListItem", position: 2, name: "یادداشت‌ها", item: "https://byte.food/log" },
          {
            "@type": "ListItem",
            position: 3,
            name: article.title_fa,
            item: `https://byte.food/log/${article.slug}`,
          },
        ],
      }
    : null;

  return (
    <>
      {articleLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }} />
      )}
      {breadcrumbLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      )}
      <ArticleScreen slug={slug} />
    </>
  );
}
