import type { Metadata } from "next";
import { listAdminArticles } from "@/lib/repositories/articles";
import { ArticlesClient } from "../articles/articles-client";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — Videos",
  robots: { index: false, follow: false },
};

export default async function AdminVideosPage() {
  const initial = await listAdminArticles({ page: 1, pageSize: 10, tag: "video" });
  return <ArticlesClient initial={initial} mode="videos" />;
}
