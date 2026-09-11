import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getAdminArticleByRef } from "@/lib/repositories/articles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Article",
  robots: { index: false, follow: false },
};

/**
 * U — legacy /admin/articles/[id] (the old B2 full editor) is now a 307
 * redirect to the UNIFIED editor (/admin/articles/{slug}/edit). Accepts
 * BOTH the article cuid and the slug. Unknown ref → the existing 404
 * boundary.
 */
export default async function ArticleRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: ref } = await params;
  const article = await getAdminArticleByRef(ref);
  if (!article) notFound();
  redirect(`/admin/articles/${article.slug}/edit`);
}
