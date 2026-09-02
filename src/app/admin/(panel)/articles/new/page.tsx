import type { Metadata } from "next";
import { NewArticleForm } from "./new-article-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — New article",
  robots: { index: false, follow: false },
};

export default function NewArticlePage() {
  return <NewArticleForm />;
}
