import { RecipeContentProvider } from "@/data/client";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRecipeSeoContext } from "@/data";
import { getSiteRecipeBundle } from "@/lib/site-content";
import { getRecipeCalorieGate, getRecipeFamilyNutrition } from "@/lib/repositories/nutrition";
import { listPublicPlaylistsForRecipe } from "@/lib/repositories/playlists";
import { getRecipeCookCount } from "@/lib/repositories/cook-log";
import { getRecipeRatingSummary } from "@/lib/repositories/recipe-ratings";
import {
  getEntityTotalViews,
  getRecipeAnalyticsContext,
} from "@/lib/repositories/analytics";
import { ViewTracker } from "@/components/analytics/view-tracker";
import { RecipeFamilyScreen } from "@/screens/recipe-family-screen";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildRecipeJsonLd,
  type JsonObject,
  serializeJsonLd,
} from "@/lib/seo/jsonld";
import { buildPageMetadata } from "@/lib/seo/metadata";

/** SEO1b — the canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

/**
 * /recipes/:slug — FAMILY page, real server route (R2).
 * Renders dynamically per request so viewer-tier gating stays exact while the
 * underlying tier-scoped recipe bundle remains cached independently.
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const bundle = await getSiteRecipeBundle(slug);
  if (!bundle) {
    notFound();
  }
  const { recipe } = bundle;
  return buildPageMetadata({
    title: recipe.meta_title_fa ?? recipe.title_fa,
    description: recipe.meta_description_fa ?? recipe.description_fa,
    fallbackDescription: `${recipe.title_fa} — دستور پخت گام‌به‌گام با اندازه‌گیری دقیق مواد، زمان آماده‌سازی و جدول تغذیه در بایت.`,
    canonical: `/recipes/${recipe.slug}`,
    image: recipe.image,
    imageAlt: recipe.title_fa,
    ogType: "article",
  });
}

export default async function RecipeFamilyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const bundle = await getSiteRecipeBundle(slug);
  if (!bundle) notFound();
  const { recipe, ingredients, vertical } = bundle;
  const minimalSeoSnapshot = {
    verticals: vertical ? [vertical] : [],
    ingredients,
    tags: [],
    recipes: [],
    articles: [],
    products: [],
    playlists: [],
  };

  const [analyticsCtx, computedNutrition, calorieGate, seo, memberPlaylists, cookCount, ratingSummary] = await Promise.all([
    getRecipeAnalyticsContext(slug),
    getRecipeFamilyNutrition(slug),
    getRecipeCalorieGate(slug),
    getRecipeSeoContext(slug, undefined, recipe, minimalSeoSnapshot),
    listPublicPlaylistsForRecipe(slug),
    getRecipeCookCount(slug),
    getRecipeRatingSummary(slug),
  ]);
  const showCreatorViews = !!analyticsCtx?.authorIsCreator;
  const viewCount = showCreatorViews ? await getEntityTotalViews("recipe", analyticsCtx!.recipeId) : null;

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
    ? buildRecipeJsonLd({
        family: { ...seo.family, pagePath: `/recipes/${recipe.slug}` },
        variation: seo.variation,
        lang: "fa",
        baseUrl: SITE_URL,
        rating:
          ratingSummary.count > 0
            ? { ratingValue: ratingSummary.average, ratingCount: ratingSummary.count }
            : undefined,
      })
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
      {analyticsCtx?.recipeId && <ViewTracker entityType="recipe" entityId={analyticsCtx.recipeId} />}
      <RecipeContentProvider recipe={recipe} ingredients={ingredients}><RecipeFamilyScreen
        slug={slug}
        computedNutrition={computedNutrition ?? undefined}
        calorieGate={calorieGate}
        viewCount={viewCount}
        memberPlaylists={memberPlaylists}
        initialCookCount={cookCount}
        initialRatingAverage={ratingSummary.average}
        initialRatingCount={ratingSummary.count}
      /></RecipeContentProvider>
    </>
  );
}
