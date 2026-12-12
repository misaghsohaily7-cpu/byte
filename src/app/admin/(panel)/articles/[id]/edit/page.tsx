import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  articleBlocksToText,
  getAdminArticleByRef,
} from "@/lib/repositories/articles";
import { listAuthors } from "@/lib/repositories/users";
import { getRegistries } from "@/lib/repositories/recipes";
import { ArticleEditShell } from "./article-edit-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Edit article",
  robots: { index: false, follow: false },
};

/**
 * /admin/articles/[id]/edit — U, the UNIFIED article editor. The [id]
 * param name is forced by the pre-existing sibling /admin/articles/[id]
 * route; the VALUE is the article slug (cuid ids resolve too). ONE shell,
 * ONE tab system (?tab=base|content|seo), publish ONLY in the shell
 * header. The old "simple editor (B2)" page header is gone.
 *
 * Body blocks are flattened to plain text for the textarea (round-trip
 * contract in src/lib/repositories/articles.ts). Unknown ref → redirect
 * to /admin/content.
 */
export default async function ArticleEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: ref } = await params;
  const article = await getAdminArticleByRef(ref);
  if (!article) redirect("/admin/content");

  const registries = await getRegistries();
  const authors = await listAuthors();

  return (
    <ArticleEditShell
      article={{
        id: article.id,
        slug: article.slug,
        titleFa: article.titleFa,
        titleEn: article.titleEn,
        excerptFa: article.excerptFa,
        excerptEn: article.excerptEn,
        bodyFaText: articleBlocksToText(article.bodyFa),
        bodyEnText: articleBlocksToText(article.bodyEn),
        cover: article.cover,
        verticalId: article.verticalId,
        tagSlugs: article.tagSlugs,
        relatedRecipeIds: article.relatedRecipeIds,
        relatedArticleIds: article.relatedArticleIds,
        relatedProductIds: article.relatedProductIds,
        relatedToolIds: article.relatedToolIds,
        publishDate: article.publishDate.slice(0, 10),
        published: article.published,
        statusFa: article.statusFa,
        statusEn: article.statusEn,
        isPro: article.isPro,
        accessLevel: article.accessLevel,
        isSample: article.isSample,
        authorId: article.authorId,
        metaTitleFa: article.metaTitleFa,
        metaTitleEn: article.metaTitleEn,
        metaDescriptionFa: article.metaDescriptionFa,
        metaDescriptionEn: article.metaDescriptionEn,
        // T1 — rich content (takeaways ships as a raw JSON string)
        takeawaysJson:
          article.takeawaysJson == null ? null : JSON.stringify(article.takeawaysJson),
        seriesName: article.seriesName,
        seriesPosition: article.seriesPosition,
      }}
      authors={authors}
      verticals={registries.verticals}
      tags={registries.tags}
      recipes={registries.recipesLight}
      articles={registries.articlesLight}
      products={registries.productsLight}
    />
  );
}
