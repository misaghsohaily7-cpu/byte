import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getIngredient, getRecipes, getVariation, itemGrams, lockRecipeFamilyForFree } from "@/data";
import { isGatingEnabled } from "@/lib/settings";
import { VariationScreen } from "@/screens/variation-screen";

/**
 * /recipes/:slug/:variation — VARIATION, real server route (R2 Batch B).
 * generateStaticParams + ISR (revalidate: 60). Per-variation metadata and
 * the Recipe JSON-LD (recipeIngredient grams + HowToStep instructions)
 * are rendered SERVER-SIDE — replacing the old client-side head injection.
 * The interactive body stays the client screen (step checklist with the
 * SAME localStorage keys as before, favorites, language, ?x= batch scale).
 */
export const revalidate = 60;

export async function generateStaticParams() {
  const recipes = await getRecipes();
  return recipes.flatMap((recipe) =>
    recipe.variations.map((variation) => ({
      slug: recipe.slug,
      variation: variation.slug,
    })),
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; variation: string }>;
}): Promise<Metadata> {
  const { slug, variation: variationSlug } = await params;
  const found = await getVariation(slug, variationSlug);
  if (!found) {
    return { title: "روایت پیدا نشد" };
  }
  const { recipe, variation } = found;
  const title = `${variation.name_fa} — ${recipe.title_fa}`;
  return {
    title,
    description: recipe.description_fa,
    alternates: { canonical: `/recipes/${recipe.slug}/${variation.slug}` },
    openGraph: {
      title: `${title} | BYTE`,
      description: recipe.description_fa,
      url: `/recipes/${recipe.slug}/${variation.slug}`,
      images: [{ url: recipe.image, alt: recipe.title_fa }],
    },
  };
}

export default async function VariationPage({
  params,
}: {
  params: Promise<{ slug: string; variation: string }>;
}) {
  const { slug, variation: variationSlug } = await params;
  const found = await getVariation(slug, variationSlug);
  if (!found) notFound(); // R4c-1: real 404 status

  /* Server-side JSON-LD — same shape the old client effect produced
     (FA default, now crawler-visible without JS).
     R5b Phase 3 — SEO honesty: while gating is ON, structured data
     describes ONLY the FREE portion (HowToStep texts of pro tips are
     stripped for EVERYONE — crawlers see the anonymous view; a member's
     HTML must not leak pro text into structured data either). */
  const freeRecipe = (await isGatingEnabled()) ? lockRecipeFamilyForFree(found.recipe) : found.recipe;
  const recipeLd = found
    ? await (async () => {
        const { recipe, variation } = found;
        const formula = variation.formula;
        return {
          "@context": "https://schema.org",
          "@type": "Recipe",
          name: `${variation.name_fa} — ${recipe.title_fa}`,
          description: recipe.description_fa,
          image: `https://byte.food${recipe.image}`,
          recipeCategory: recipe.category,
          recipeCuisine: "ایرانی/ایتالیایی",
          recipeYield: `${formula.target.pieces} × ${formula.target.weight_per_piece_g} g`,
          totalTime: `PT${recipe.prep_min + recipe.cook_min}M`,
          keywords: recipe.tags.join(", "),
          author: { "@type": "Organization", name: "BYTE — Digital Food Culture" },
          recipeIngredient: await Promise.all(
            formula.items.map(async (item) => {
              const ingredient = await getIngredient(item.ingredient);
              const name = ingredient ? ingredient.name_fa : item.ingredient;
              return `${itemGrams(formula, item.bakers_pct).toFixed(0)} g ${name}`;
            }),
          ),
          recipeInstructions: freeRecipe.variations.find((v) => v.slug === variation.slug)!.steps.map((block, i) => ({
            "@type": "HowToStep",
            position: i + 1,
            text: block.text_fa,
          })),
        };
      })()
    : null;

  const breadcrumbLd = found
    ? {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "خانه", item: "https://byte.food" },
          { "@type": "ListItem", position: 2, name: "دستورها", item: "https://byte.food/recipes" },
          {
            "@type": "ListItem",
            position: 3,
            name: found.recipe.title_fa,
            item: `https://byte.food/recipes/${found.recipe.slug}`,
          },
          {
            "@type": "ListItem",
            position: 4,
            name: found.variation.name_fa,
            item: `https://byte.food/recipes/${found.recipe.slug}/${found.variation.slug}`,
          },
        ],
      }
    : null;

  return (
    <>
      {recipeLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(recipeLd) }} />
      )}
      {breadcrumbLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      )}
      {/* T1 — FAQPage JSON-LD (EN text when present, else FA) */}
      {(() => {
        const faq = found?.recipe.faq;
        if (!faq || faq.length === 0) return null;
        const faqLd = {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faq.map((row) => ({
            "@type": "Question",
            name: row.q_en || row.q_fa,
            acceptedAnswer: { "@type": "Answer", text: row.a_en || row.a_fa },
          })),
        };
        return (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }} />
        );
      })()}
      {/* ?x= batch scale is read via useSearchParams — needs a Suspense
          boundary for static prerendering (same pattern as /recipes) */}
      <Suspense
        fallback={
          <div role="status" aria-live="polite" className="flex flex-1 items-center justify-center py-24">
            <p dir="ltr" className="animate-blink font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
              LOADING…
            </p>
          </div>
        }
      >
        <VariationScreen slug={slug} variation={variationSlug} />
      </Suspense>
    </>
  );
}
