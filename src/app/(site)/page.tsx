import type { Metadata } from "next";
import { HomeScreen } from "@/screens/home-screen";
import { HomeDynamicSections, HomeNewsletter, type ExploreGroup } from "@/screens/home-dynamic-sections";
import type { RecipeCardSummary } from "@/data/types";
import { recipeCardSummary } from "@/data/catalog-snapshot";
import { buildSiteSnapshot } from "@/lib/site-content";
import { buildItemListJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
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

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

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
  const featuredLd = buildItemListJsonLd(
    featuredRecipe ? [{ name: featuredRecipe.title_fa, url: `/recipes/${featuredRecipe.slug}`, image: featuredRecipe.image }] : [],
    SITE_URL,
    { name: "BYTE — برگزیده‌ها | Featured" },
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
