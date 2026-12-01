import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { HomeScreen } from "@/screens/home-screen";
import type { ExploreGroup } from "@/screens/home-dynamic-sections";
import type { RecipeCardSummary } from "@/data/types";

const HomeDynamicSections = dynamic(() =>
  import("@/screens/home-dynamic-sections").then((m) => m.HomeDynamicSections),
);
const HomeNewsletter = dynamic(() =>
  import("@/screens/home-dynamic-sections").then((m) => m.HomeNewsletter),
);
import { recipeCardSummary } from "@/data/catalog-snapshot";
import { buildSiteSnapshot } from "@/lib/site-content";
import { buildItemListJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata, DEFAULT_SITE_DESCRIPTION } from "@/lib/seo/metadata";
import { FeaturedCreators } from "@/components/creator/featured-creators";
import { pickRandomFeatured } from "@/lib/homepage-featured";
import { listPublicPlaylists } from "@/lib/repositories/playlists";

/** Canonical absolute origin (same constant as sitemap/metadataBase). */
const SITE_URL = "https://byte.food";

/**
 * / — HOME. Server page (R2): the client screen is server-rendered to
 * real HTML (Persian default), then hydrates and flips language if the
 * visitor has saved EN. Data still comes from src/data.
 *
 * Dynamic recipe data is server-fetched with ISR. One randomly selected
 * editorial pick joins the first hero; recent and category lists follow.
 * Empty data is skipped safely.
 */
export const revalidate = 60;

export const metadata: Metadata = buildPageMetadata({
  title: { absolute: "BYTE — دیجیتال فود کالچر | Digital Food Culture" },
  socialTitle: "BYTE — دیجیتال فود کالچر | Digital Food Culture",
  description: DEFAULT_SITE_DESCRIPTION,
  canonical: "/",
  ogType: "website",
});

const EXPLORE_VERTICALS = ["cooking", "coffee", "bakery", "pastry", "drinks", "health"] as const;

export default async function HomePage() {
  // The site layout already needs this public catalog. Reuse its request/data
  // cache instead of issuing three more full-recipe queries for home cards.
  const [snapshot, playlists] = await Promise.all([buildSiteSnapshot(), listPublicPlaylists("home")]);
  const recipes = snapshot.recipes;
  const featuredRecipes = recipes.filter((recipe) => recipe.featured).slice(0, 12);
  const recentRecipes = [...recipes].reverse().slice(0, 12);
  const verticals = snapshot.verticals;
  const explore: Record<string, RecipeCardSummary[]> = Object.fromEntries(
    EXPLORE_VERTICALS.map((id) => [
      id,
      recipes.filter((recipe) => recipe.vertical === id).slice(-3).reverse().map(recipeCardSummary),
    ]),
  );
  const featuredPool = featuredRecipes.length > 1 ? featuredRecipes : recentRecipes;
  const pickedFeatured = pickRandomFeatured(featuredPool);
  const featuredRecipe = pickedFeatured ? recipeCardSummary(pickedFeatured) : undefined;
  const otherRecentRecipes = recentRecipes
    .slice(0, 6)
    .filter((recipe) => recipe.slug !== featuredRecipe?.slug)
    .map(recipeCardSummary);

  const exploreVerticals = EXPLORE_VERTICALS.flatMap((id): ExploreGroup[] => {
    const vertical = verticals.find((v) => v.id === id);
    const verticalRecipes = (explore[id] ?? [])
      .filter((recipe) => recipe.slug !== featuredRecipe?.slug);
    return vertical ? [{ vertical, recipes: verticalRecipes }] : [];
  });

  /* SEO1c — ItemList stays aligned with the recipe spotlight rendered in
     the first hero. WebSite + SearchAction rides the PublicShell around it. */
  const featuredList = [
    ...(featuredRecipe ? [featuredRecipe] : []),
    ...otherRecentRecipes,
  ].slice(0, 12);
  const featuredLd = buildItemListJsonLd(
    featuredList.map((recipe) => ({
      name: recipe.title_fa,
      url: `/recipes/${recipe.slug}`,
      image: recipe.image,
    })),
    SITE_URL,
    { name: "BYTE — برگزیده‌ها | Featured Recipes" },
  );

  return (
    <>
      {featuredLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(featuredLd) }}
        />
      )}
      <HomeScreen featuredRecipe={featuredRecipe} playlists={playlists} />
      <HomeDynamicSections
        recentRecipes={otherRecentRecipes}
        exploreVerticals={exploreVerticals}
      />
      {/* I8 — Platinum creators spotlight (renders nothing when none exist) */}
      <FeaturedCreators />
      <HomeNewsletter />
    </>
  );
}
