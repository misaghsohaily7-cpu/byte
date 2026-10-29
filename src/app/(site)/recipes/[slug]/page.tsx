import { RecipeContentProvider } from "@/data/client";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRecipeSeoContext, getRecipes } from "@/data";
import { buildSiteSnapshot } from "@/lib/site-content";
import { getRecipeFamilyNutrition } from "@/lib/repositories/nutrition";
import {
  getEntityTotalViews,
  getRecipeAnalyticsContext,
} from "@/lib/repositories/analytics";
import { ViewTracker } from "@/components/analytics/view-tracker";
import { RecipeFamilyScreen } from "@/screens/recipe-family-screen";
import { buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildRecipeJsonLd,
  type JsonObject, serializeJsonLd } from "@/lib/seo/jsonld";

/** SEO1b — canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";
/**
 * /recipes/:slug — RECIPE FAMILY, real server route (R2 Batch A).
 * This route must render per request because the content snapshot and
 * nutrition/SEO expose different fields by the authenticated viewer's
 * access tier. Public snapshot data remains tier-keyed and cached separately.
 * Metadata and Recipe JSON-LD are rendered server-side; the interactive body
 * stays the client screen (favorites/save, language).
 */
export const dynamic = "force-dynamic";
export const revalidate = 60;

export async function generateStaticParams() {
  return getRecipes().then((recipes) => recipes.map((recipe) => ({ slug: recipe.slug })));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const snapshot = await buildSiteSnapshot();
  const recipe = snapshot.recipes.find((item) => item.slug === slug);
  if (!recipe) {
    return { title: "دستور پیدا نشد" };
  }
  return {
    title: recipe.title_fa,
    description: recipe.description_fa,
    alternates: { canonical: `/recipes/${recipe.slug}` },
    openGraph: {
      title: `${recipe.title_fa} | BYTE`,
      description: recipe.description_fa,
      url: `/recipes/${recipe.slug}`,
      images: [{ url: recipe.image, alt: recipe.title_fa }],
    },
  };
}

export default async function RecipeFamilyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const snapshot = await buildSiteSnapshot();
  const recipe = snapshot.recipes.find((item) => item.slug === slug);
  if (!recipe) notFound(); // R4c-1: real 404 status; design lives in not-found.tsx

  /* I4 — analytics, nutrition and JSON-LD data do not depend on one another;
     resolve them together instead of waiting through three DB round-trips. */
  const [analyticsCtx, computedNutrition, seo] = await Promise.all([
    getRecipeAnalyticsContext(slug),
    getRecipeFamilyNutrition(slug),
    getRecipeSeoContext(slug, undefined, recipe, snapshot),
  ]);
  const trackable = !!analyticsCtx?.authorIsCreator;
  const viewCount = trackable ? await getEntityTotalViews("recipe", analyticsCtx!.recipeId) : null;

  // A multi-variation family is a collection, not the first variation's recipe.
  const recipeLd: JsonObject | null = recipe.variations.length > 1 ? {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    url: `${SITE_URL}/recipes/${recipe.slug}`,
    name: recipe.title_fa,
    mainEntity: {
      "@type": "ItemList",
      itemListElement: recipe.variations.map((variation, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: variation.name_fa,
        url: `${SITE_URL}/recipes/${recipe.slug}/${variation.slug}`,
      })),
    },
  } : seo
    ? buildRecipeJsonLd({ family: seo.family, variation: seo.variation, lang: "fa", baseUrl: SITE_URL })
    : null;
  const breadcrumbLd = seo
    ? buildBreadcrumbJsonLd(
        [
          { name: "خانه", url: "/" },
          { name: "دستورها", url: "/recipes" },
          { name: seo.family.title_fa, url: `/recipes/${seo.family.slug}` },
        ],
        SITE_URL,
      )
    : null;
  const faqLd = seo ? buildFaqJsonLd(seo.faq, "fa") : null;

  return (
    <>
      {recipeLd && Object.keys(recipeLd).length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(recipeLd) }} />
      )}
      {breadcrumbLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }} />
      )}
      {faqLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqLd) }} />
      )}
      {trackable && <ViewTracker entityType="recipe" entityId={analyticsCtx!.recipeId} />}
      <RecipeContentProvider recipe={recipe}><RecipeFamilyScreen
        slug={slug}
        computedNutrition={computedNutrition ?? undefined}
        viewCount={viewCount}
      /></RecipeContentProvider>
    </>
  );
}

