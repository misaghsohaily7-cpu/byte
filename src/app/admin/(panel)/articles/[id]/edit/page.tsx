import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  articleBlocksToText,
  getAdminArticleByRef,
} from "@/lib/repositories/articles";
import { listAuthors } from "@/lib/repositories/users";
import { getRegistries } from "@/lib/repositories/recipes";
import { ArticleEditClient } from "./edit-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Edit article",
  robots: { index: false, follow: false },
};

/**
 * /admin/articles/[id]/edit (B2) — SIMPLE article editor. The [id] param
 * name is forced by the pre-existing sibling /admin/articles/[id] route
 * (Next.js forbids two different dynamic names at the same level); the
 * VALUE is the article slug. View access = any panel role via the (panel)
 * layout; the PUT API independently re-checks the live panel role.
 *
 * Body blocks are flattened to plain text for the textarea (round-trip
 * contract in src/lib/repositories/articles.ts). Unknown slug → redirect
 * back to /admin/content.
 */
export default async function ArticleEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: slug } = await params;
  const article = await getAdminArticleByRef(slug);
  if (!article) redirect("/admin/content");

  const registries = await getRegistries();
  const authors = await listAuthors();

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">
          Edit article
        </h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          slug: {article.slug} · simple editor (B2) · save revalidates the
          public site
        </p>
      </div>
      <ArticleEditClient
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
          publishDate: article.publishDate.slice(0, 10),
          published: article.published,
          isPro: article.isPro,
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
      />
    </div>
  );
}
