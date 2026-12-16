import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { ContentProvider } from "@/data/client";
import { buildPublicSiteShellSnapshot, buildSiteCatalogSnapshot } from "@/lib/site-content";
import { getRecipeNutritionIndex } from "@/lib/repositories/nutrition";
import { listPublicPlaylists } from "@/lib/repositories/playlists";
import { getSiteConfig } from "@/lib/site-config";
import { RecipesScreen } from "@/screens/recipes-screen";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, buildWebPageJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata, resolveListingSeoState } from "@/lib/seo/metadata";
import { matchesRecipeFilters } from "@/lib/public-content-filters";

/** Canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

/**
 * /recipes — server page (R2 Batch A). Static shell with ISR
 * (revalidate: 60). The listing body is the client screen (URL-driven
 * filters stay interactive after hydration); the ItemList JSON-LD below
 * is rendered server-side.
 */
export const revalidate = 60;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const ui = UI.recipes as Record<string, string>;
  const sp = await searchParams;
  const verticalParam = Array.isArray(sp.vertical) ? sp.vertical[0] : sp.vertical;
  const listingSeo = resolveListingSeoState("/recipes", sp, [
    "vertical",
    "category",
    "q",
    "tag",
    "tagGroup",
    "ingredient",
    "difficulty",
    "sort",
    "time",
    "totalTime",
    "pageSize",
    "page-size",
  ]);
  let description = ui.sub_fa ?? ui.sub_en ?? "";
  let title = ui.title_fa;
  if (verticalParam) {
    const snapshot = await buildPublicSiteShellSnapshot();
    const v = snapshot.verticals.find((item) => item.id === verticalParam);
    if (v) {
      title = `${ui.title_fa} · ${v.name_fa}`;
      description = v.subtitle_fa || v.tagline_fa || description;
    }
  }
  return buildPageMetadata({
    title,
    description,
    fallbackDescription:
      "مرور و جست‌وجوی دستور پخت‌های دقیق بایت بر اساس بخش‌های غذا، درصد نانوایی، زمان آماده‌سازی، سطح سختی و جدول ارزش غذایی.",
    canonical: listingSeo.canonical,
    noIndex: listingSeo.noIndex,
  });
}

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ vertical?: string | string[]; q?: string | string[] }>;
}) {
  /* SEO1c — ItemList describes the canonical directory. Search and facet
     query strings are shareable UI state, not separate indexable collections.
     UI5 — one batched SSR read powers every card's calorie badge. */
  const [{ vertical: vp, q: qp }, snapshot, nutritionIndex, recipesSlotPlaylists, indexPlaylists, siteConfig] = await Promise.all([
    searchParams,
    buildSiteCatalogSnapshot(),
    getRecipeNutritionIndex(),
    listPublicPlaylists("recipes"),
    listPublicPlaylists("index"),
    getSiteConfig(),
  ]);
  const seenPlaylistIds = new Set<string>();
  const recipePlaylists = [...recipesSlotPlaylists, ...indexPlaylists].filter((pl) => {
    if (pl.recipeCount <= 0 || seenPlaylistIds.has(pl.id)) return false;
    seenPlaylistIds.add(pl.id);
    return true;
  });
  const verticalParam = Array.isArray(vp) ? vp[0] : vp;
  const queryParam = Array.isArray(qp) ? qp[0] ?? "" : qp ?? "";
  const all = snapshot.recipes;
  const ingredientsById = new Map(snapshot.ingredients.map((ingredient) => [ingredient.id, ingredient]));
  const tagsBySlug = new Map(snapshot.tags.map((tag) => [tag.slug, tag]));
  const recipeSearchMatches = queryParam.trim()
    ? all.filter((recipe) => matchesRecipeFilters(recipe, { query: queryParam }, ingredientsById, tagsBySlug)).map((recipe) => recipe.slug)
    : undefined;
  const vertical = verticalParam
    ? snapshot.verticals.find((item) => item.id === verticalParam)
    : undefined;
  const listLd = buildItemListJsonLd(
    all.slice(0, 60).map((recipe) => ({
      name: recipe.title_fa,
      url: `/recipes/${recipe.slug}`,
      image: recipe.image,
    })),
    SITE_URL,
    { name: vertical ? `BYTE — دستورها · ${vertical.name_fa}` : "BYTE — دستورها | Recipes" },
  );
  const collectionLd = buildWebPageJsonLd({
    type: "CollectionPage",
    name: "دستورها | BYTE",
    description:
      "مجموعه کامل دستور پخت‌های بایت با درصد نانوایی، فرمول استاندارد و ابزار مقیاس‌پذیری.",
    url: "/recipes",
    baseUrl: SITE_URL,
    mainEntity: listLd,
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "دستورها", url: "/recipes" },
    ],
    SITE_URL,
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      {/* Override the slim shell snapshot with the ingredient-filterable catalog on /recipes. */}
      <ContentProvider content={snapshot}>
        <Suspense
          fallback={
            <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
              <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
                LOADING…
              </p>
            </div>
          }
        >
          <RecipesScreen
            nutritionIndex={nutritionIndex}
            verticalToken={vertical?.color ?? "mustard"}
            recipeSearchMatches={recipeSearchMatches}
            playlists={recipePlaylists}
            siteConfig={siteConfig}
          />
        </Suspense>
      </ContentProvider>
    </>
  );
}
