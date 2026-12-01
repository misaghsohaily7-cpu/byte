import { RecipeContentProvider } from "@/data/client";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRecipes, getRecipeSeoContext } from "@/data";
import { buildSiteSnapshot } from "@/lib/site-content";
import { getRecipeFamilyNutrition } from "@/lib/repositories/nutrition";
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
 * generateStaticParams pre-renders every published family at build time;
 * revalidate=60 refreshes it cleanly.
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
    notFound();
  }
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
  const snapshot = await buildSiteSnapshot();
  const recipe = snapshot.recipes.find((item) => item.slug === slug);
  if (!recipe) notFound();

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
    ? buildRecipeJsonLd({
        family: { ...seo.family, pagePath: `/recipes/${recipe.slug}` },
        variation: seo.variation,
        lang: "fa",
        baseUrl: SITE_URL,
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
      {trackable && <ViewTracker entityType="recipe" entityId={analyticsCtx!.recipeId} />}
      <RecipeContentProvider recipe={recipe}><RecipeFamilyScreen
        slug={slug}
        computedNutrition={computedNutrition ?? undefined}
        viewCount={viewCount}
      /></RecipeContentProvider>
    </>
  );
}
