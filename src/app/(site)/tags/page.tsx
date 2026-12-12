import type { Metadata } from "next";
import { Suspense } from "react";
import { buildBreadcrumbJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata, resolveListingSeoState } from "@/lib/seo/metadata";
import { TagsIndexScreen } from "@/screens/tags-index-screen";

/**
 * /tags — the tag registry index (R6 STEP C).
 */
export const revalidate = 60;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const listingSeo = resolveListingSeoState("/tags", sp, ["q", "group", "pageSize", "page-size"]);
  return buildPageMetadata({
    title: "برچسب‌ها",
    description:
      "همهٔ برچسب‌ها و موضوعات بایت — مرور دستور پخت‌ها، یادداشت‌های علمی، ابزارها و محصولات بر اساس محورهای موضوعی.",
    canonical: listingSeo.canonical,
    noIndex: listingSeo.noIndex,
  });
}

export default function TagsIndexPage() {
  const pageLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "برچسب‌ها | BYTE",
    description: "فهرست برچسب‌های موضوعی بایت در دستورها، یادداشت‌ها و محصولات.",
    url: "/tags",
    baseUrl: "https://byte.food",
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "برچسب‌ها", url: "/tags" },
    ],
    "https://byte.food",
  );
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      <Suspense fallback={<div aria-busy="true" className="min-h-[45vh] flex-1 bg-cream" />}>
        <TagsIndexScreen />
      </Suspense>
    </>
  );
}
