import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentProvider } from "@/data/client";
import { buildSiteCatalogSnapshot } from "@/lib/site-content";
import { getRecipeNutritionIndex } from "@/lib/repositories/nutrition";
import { IngredientsScreen } from "@/screens/ingredients-screen";
import {
  buildBreadcrumbJsonLd,
  buildWebPageJsonLd,
  serializeJsonLd,
} from "@/lib/seo/jsonld";
import { buildPageMetadata, resolveListingSeoState } from "@/lib/seo/metadata";

const SITE_URL = "https://byte.food";

export const revalidate = 60;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const listingSeo = resolveListingSeoState("/ingredients", sp, [
    "ingredient",
    "tag",
    "vertical",
    "mode",
    "type",
    "q",
    "pageSize",
    "page-size",
  ]);
  return buildPageMetadata({
    title: "مواد اولیه و یخچال‌گردی | Ingredient Finder",
    description:
      "جست‌وجو و انتخاب ترکیبی مواد اولیه برای پیدا کردن دستور پخت‌هایی که دقیقاً با مواد موجود در خانه آماده می‌شوند.",
    fallbackDescription:
      "انتخاب چند مادهٔ اولیه هم‌زمان برای پیدا کردن دستورهای مرتبط در بایت.",
    canonical: listingSeo.canonical,
    noIndex: listingSeo.noIndex,
  });
}

export default async function IngredientsPage() {
  const [snapshot, nutritionIndex] = await Promise.all([
    buildSiteCatalogSnapshot(),
    getRecipeNutritionIndex(),
  ]);

  const pageLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "مواد اولیه و یخچال‌گردی | BYTE",
    description:
      "جست‌وجو و انتخاب چندگانهٔ مواد اولیه برای یافتن دستور پخت‌های دقیق.",
    url: "/ingredients",
    baseUrl: SITE_URL,
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "مواد اولیه", url: "/ingredients" },
    ],
    SITE_URL,
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      <ContentProvider content={snapshot}>
        <Suspense
          fallback={<div aria-busy="true" className="min-h-[55vh] flex-1 bg-cream" />}
        >
          <IngredientsScreen nutritionIndex={nutritionIndex} />
        </Suspense>
      </ContentProvider>
    </>
  );
}
