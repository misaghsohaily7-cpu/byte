import type { Metadata } from "next";
import { Suspense } from "react";
import { UI, getRecipes } from "@/data";
import { RecipesScreen } from "@/screens/recipes-screen";

/**
 * /recipes — server page (R2 Batch A). Static shell with ISR
 * (revalidate: 60). The listing body is the client screen (URL-driven
 * filters stay interactive after hydration); the ItemList JSON-LD below
 * is rendered server-side.
 */
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const ui = UI.recipes as Record<string, string>;
  return {
    title: ui.title_fa,
    description: ui.sub_fa ?? ui.sub_en,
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
