import type { Metadata } from "next";
import { Suspense } from "react";
import { UI, getRecipes, getVertical } from "@/data";
import { getRecipeNutritionIndex } from "@/lib/repositories/nutrition";
import { RecipesScreen } from "@/screens/recipes-screen";
import { buildItemListJsonLd , serializeJsonLd } from "@/lib/seo/jsonld";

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
  searchParams: Promise<{ vertical?: string | string[] }>;
}): Promise<Metadata> {
  const ui = UI.recipes as Record<string, string>;
  const { vertical: vp } = await searchParams;
  const verticalParam = Array.isArray(vp) ? vp[0] : vp;
  // ONT1 — a filtered world swaps in its bilingual hero subtitle (FA default)
  let description = ui.sub_fa ?? ui.sub_en;
  if (verticalParam) {
    const v = await getVertical(verticalParam);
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
  searchParams: Promise<{ vertical?: string | string[] }>;
}) {
  /* SEO1c — ItemList through the single @/lib/seo/jsonld source. A
     ?vertical=X filter narrows the list honestly (only the families in that
     world); the client screen keeps the same filter semantics. */
  const { vertical: vp } = await searchParams;
  const verticalParam = Array.isArray(vp) ? vp[0] : vp;
  const all = await getRecipes();
  const recipes = verticalParam ? all.filter((r) => r.vertical === verticalParam) : all;
  const vertical = verticalParam ? await getVertical(verticalParam) : undefined;
  const jsonLd = buildItemListJsonLd(
    recipes.map((recipe) => ({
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
        <RecipesScreen nutritionIndex={nutritionIndex} verticalToken={vertical?.color ?? "mustard"} />
      </Suspense>
    </>
  );
}
