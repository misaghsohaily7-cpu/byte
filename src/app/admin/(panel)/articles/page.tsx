import type { Metadata } from "next";
import { listAdminArticles } from "@/lib/repositories/articles";
import { ArticlesClient } from "./articles-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Articles",
  robots: { index: false, follow: false },
};

export default async function AdminArticlesPage() {
  const initial = await listAdminArticles({ page: 1, pageSize: 10 });
  return <ArticlesClient initial={initial} />;
}
