import type { Metadata } from "next";
import { Suspense } from "react";
import { UI } from "@/data";
import { buildSiteSnapshot } from "@/lib/site-content";
import { getRecipeNutritionIndex } from "@/lib/repositories/nutrition";
import { RecipesScreen } from "@/screens/recipes-screen";
import { buildItemListJsonLd , serializeJsonLd } from "@/lib/seo/jsonld";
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
  searchParams: Promise<{ vertical?: string | string[]; q?: string | string[] }>;
}): Promise<Metadata> {
  const ui = UI.recipes as Record<string, string>;
  const { vertical: vp } = await searchParams;
  const verticalParam = Array.isArray(vp) ? vp[0] : vp;
  // ONT1 — a filtered world swaps in its bilingual hero subtitle (FA default)
  let description = ui.sub_fa ?? ui.sub_en;
  if (verticalParam) {
    const snapshot = await buildSiteSnapshot();
    const v = snapshot.verticals.find((item) => item.id === verticalParam);
    if (v?.subtitle_fa) description = v.subtitle_fa;
    else if (v?.subtitle_en) description = v.subtitle_en;
  }
  return {
    title: ui.title_fa,
    description,
    alternates: { canonical: "/recipes" },
  };
}

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ vertical?: string | string[]; q?: string | string[] }>;
}) {
  /* SEO1c — ItemList describes the canonical directory. Search and facet
     query strings are shareable UI state, not separate indexable collections. */
  const { vertical: vp, q: qp } = await searchParams;
  const verticalParam = Array.isArray(vp) ? vp[0] : vp;
  const queryParam = Array.isArray(qp) ? qp[0] ?? "" : qp ?? "";
  const snapshot = await buildSiteSnapshot();
  const all = snapshot.recipes;
  const ingredientsById = new Map(snapshot.ingredients.map((ingredient) => [ingredient.id, ingredient]));
  const tagsBySlug = new Map(snapshot.tags.map((tag) => [tag.slug, tag]));
  const recipeSearchMatches = queryParam.trim()
    ? all.filter((recipe) => matchesRecipeFilters(recipe, { query: queryParam }, ingredientsById, tagsBySlug)).map((recipe) => recipe.slug)
    : undefined;
  const vertical = verticalParam
    ? snapshot.verticals.find((item) => item.id === verticalParam)
    : undefined;
  const jsonLd = buildItemListJsonLd(
    all.map((recipe) => ({
      name: recipe.title_fa,
      url: `/recipes/${recipe.slug}`,
      image: recipe.image,
    })),
    SITE_URL,
    { name: vertical ? `BYTE — دستورها · ${vertical.name_fa}` : "BYTE — دستورها | Recipes" },
  );

  /* UI5 — one batched SSR read powers every card's calorie badge (the
     index is keyed by slug, so client-side world/category filtering keeps
     working untouched). */
  const nutritionIndex = await getRecipeNutritionIndex();

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      )}
      {/* useSearchParams inside the screen needs a Suspense boundary
          for static prerendering */}
      <Suspense
        fallback={
          <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
            <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
              LOADING…
            </p>
          </div>
        }
      >
        <RecipesScreen nutritionIndex={nutritionIndex} verticalToken={vertical?.color ?? "mustard"} recipeSearchMatches={recipeSearchMatches} />
      </Suspense>
    </>
  );
}
