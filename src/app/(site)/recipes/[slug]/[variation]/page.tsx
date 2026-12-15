import { RecipeContentProvider } from "@/data/client";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { getRecipeSeoContext } from "@/data";
import { getSiteRecipeBundle } from "@/lib/site-content";
import { VariationScreen } from "@/screens/variation-screen";
import { getRecipeCalorieGate, getRecipeNutrition } from "@/lib/repositories/nutrition";
import { listPublicPlaylistsForRecipe } from "@/lib/repositories/playlists";
import { getRecipeCookCount } from "@/lib/repositories/cook-log";
import { getRecipeRatingSummary } from "@/lib/repositories/recipe-ratings";
import { buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildRecipeJsonLd,
  type JsonObject, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

/** SEO1b — the canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

const getSnapshotVariation = cache(async (slug: string, variationSlug: string) => {
  const bundle = await getSiteRecipeBundle(slug);
  const variation = bundle?.recipe.variations.find((item) => item.slug === variationSlug);
  return bundle && variation ? { ...bundle, variation } : undefined;
});

/**
 * /recipes/:slug/:variation — VARIATION, real server route (R2 Batch B).
 * This route must render per request because nutrition, content snapshots
 * and JSON-LD respect the authenticated viewer's access tier. The public
 * tier-aware content snapshot remains cached independently. Metadata and
 * Recipe JSON-LD are rendered server-side; the interactive body stays the
 * client screen (step checklist, favorites, language and batch scaling).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; variation: string }>;
}): Promise<Metadata> {
  const { slug, variation: variationSlug } = await params;
  const found = await getSnapshotVariation(slug, variationSlug);
  if (!found) {
    notFound();
  }
  const { recipe, variation } = found;
  const title = recipe.meta_title_fa ?? `${variation.name_fa} — ${recipe.title_fa}`;
  return buildPageMetadata({
    title,
    description: recipe.meta_description_fa ?? recipe.description_fa,
    fallbackDescription: `${variation.name_fa} برای ${recipe.title_fa} — فرمول دقیق، نسبت مواد و مراحل پخت در بایت.`,
    canonical: `/recipes/${recipe.slug}/${variation.slug}`,
    image: recipe.image,
    imageAlt: recipe.title_fa,
    ogType: "article",
  });
}

export default async function VariationPage({
  params,
}: {
  params: Promise<{ slug: string; variation: string }>;
}) {
  const { slug, variation: variationSlug } = await params;
  const found = await getSnapshotVariation(slug, variationSlug);
  if (!found) notFound();
  /* SEO1b — the JSON-LD is built from the resolved repo context through the
     SINGLE source @/lib/seo/jsonld (ARCHITECTURE §11): Recipe + 4-item
     BreadcrumbList (Home → Recipes → Family → Variation) + FAQPage. Gating
     honesty lives in getRecipeSeoContext — while gating is ON the steps
     mirror the FREE view and locked blocks are dropped by the builder. */
  const minimalSeoSnapshot = {
    verticals: found.vertical ? [found.vertical] : [],
    ingredients: found.ingredients,
    tags: [],
    recipes: [],
    articles: [],
    products: [],
    playlists: [],
  };
  const [computedNutrition, calorieGate, seo, memberPlaylists, cookCount, ratingSummary] = await Promise.all([
    getRecipeNutrition(slug, variationSlug),
    getRecipeCalorieGate(slug),
    getRecipeSeoContext(slug, variationSlug, found.recipe, minimalSeoSnapshot),
    listPublicPlaylistsForRecipe(slug),
    getRecipeCookCount(slug),
    getRecipeRatingSummary(slug, variationSlug),
  ]);
  if (!seo) notFound(); // R4c-1: real 404 status
  const recipeLd: JsonObject | null = buildRecipeJsonLd({
    family: seo.family,
    variation: seo.variation,
    lang: "fa",
    baseUrl: SITE_URL,
    rating:
      ratingSummary.count > 0
        ? { ratingValue: ratingSummary.average, ratingCount: ratingSummary.count }
        : undefined,
  });
  const breadcrumbLd = buildBreadcrumbJsonLd(
    [
      { name: "خانه", url: "/" },
      { name: "دستورها", url: "/recipes" },
      { name: seo.family.title_fa, url: `/recipes/${seo.family.slug}` },
      { name: seo.variation.name_fa, url: `/recipes/${seo.family.slug}/${seo.variation.slug}` },
    ],
    SITE_URL,
  );
  const faqLd = buildFaqJsonLd(seo.faq, "fa");

  return (
    <>
      {recipeLd && recipeLd["@type"] && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(recipeLd) }} />
      )}
      {breadcrumbLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      )}
      {faqLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqLd) }} />
      )}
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
        <RecipeContentProvider recipe={found.recipe} ingredients={found.ingredients}><VariationScreen slug={slug} variation={variationSlug} computedNutrition={computedNutrition ?? undefined} calorieGate={calorieGate} memberPlaylists={memberPlaylists} initialCookCount={cookCount} initialRatingAverage={ratingSummary.average} initialRatingCount={ratingSummary.count} /></RecipeContentProvider>
      </Suspense>
    </>
  );
}
