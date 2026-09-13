import type { Metadata } from "next";
import { Suspense } from "react";
import { UI, getRecipes, getVertical } from "@/data";
import { RecipesScreen } from "@/screens/recipes-screen";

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

export default async function RecipesPage() {
  const recipes = await getRecipes();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "BYTE — دستورها | Recipes",
    numberOfItems: recipes.length,
    itemListElement: recipes.map((recipe, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: recipe.title_fa,
      url: `https://byte.food/recipes/${recipe.slug}`,
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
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
        <RecipesScreen />
      </Suspense>
    </>
  );
}
