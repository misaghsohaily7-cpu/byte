import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAdminArticle } from "@/lib/repositories/articles";
import { ArticleEditor } from "./editor/article-editor";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Article editor",
  robots: { index: false, follow: false },
};

export default async function ArticleEditorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const article = await getAdminArticle(id);
  if (!article) notFound();
  return <ArticleEditor initial={article} />;
}
