import type { Metadata } from "next";
import { getRegistries } from "@/lib/repositories/recipes";
import { getArticleTypeMeta } from "@/lib/article-types";
import { NewArticleForm } from "./new-article-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin — New article",
  robots: { index: false, follow: false },
};

export default async function NewArticlePage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  const [sp, registries] = await Promise.all([searchParams, getRegistries()]);
  const typeParam = Array.isArray(sp.type) ? sp.type[0] : sp.type;
  const initialArticleType = getArticleTypeMeta(typeParam)?.slug ?? "";
  return (
    <NewArticleForm
      initialArticleType={initialArticleType}
      initialVerticals={registries.verticals}
      initialTags={registries.tags}
    />
  );
}
