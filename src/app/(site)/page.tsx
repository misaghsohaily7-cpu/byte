import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { HomeScreen } from "@/screens/home-screen";
import type { ExploreGroup } from "@/screens/home-dynamic-sections";

const HomeDynamicSections = dynamic(() =>
  import("@/screens/home-dynamic-sections").then((m) => m.HomeDynamicSections),
);
import { recipeCardSummary } from "@/data/catalog-snapshot";
import { buildPublicSiteShellSnapshot } from "@/lib/site-content";
import { buildItemListJsonLd, serializeJsonLd } from "@/lib/seo/jsonld";
import { buildPageMetadata, DEFAULT_SITE_DESCRIPTION } from "@/lib/seo/metadata";
import { FeaturedCreators } from "@/components/creator/featured-creators";
import { getHomepagePopularityMaps, resolveHomepageHero } from "@/lib/homepage-popularity";
import { buildEditorPicks } from "@/lib/homepage-portal";
import { listActiveAdsForSlots } from "@/lib/repositories/ads";
import { listPublicPlaylists } from "@/lib/repositories/playlists";
import { getSiteConfig } from "@/lib/site-config";
import { listActiveSponsors } from "@/lib/repositories/sponsors";
import { SponsorStrip } from "@/components/ads/sponsor-strip";
import { resolveOccasionSpotlight } from "@/lib/curated-discovery";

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
  title: { absolute: "BYTE — فرهنگ آشپزی و غذای مدرن | Digital Food Culture" },
  socialTitle: "BYTE — فرهنگ آشپزی و غذای مدرن | Digital Food Culture",
  description: DEFAULT_SITE_DESCRIPTION,
  canonical: "/",
  ogType: "website",
});

const EXPLORE_VERTICALS = ["cooking", "coffee", "bakery", "pastry", "drinks", "health"] as const;

export default async function HomePage() {
  // The site layout already needs this slim shell catalog. Reuse its request/L1
  // cache instead of issuing full-recipe queries for home cards.
  const [snapshot, playlists, homeAds, siteConfig, popularityMaps, homeSponsors] = await Promise.all([
    buildPublicSiteShellSnapshot(),
    listPublicPlaylists("home"),
    listActiveAdsForSlots(["home_hero_below", "home_rail_top", "home_rail_sticky", "home_infeed"]),
    getSiteConfig(),
    getHomepagePopularityMaps(),
    listActiveSponsors("home_strip"),
  ]);
  const recipes = snapshot.recipes;
  const verticals = snapshot.verticals;
  const {
    featuredRecipe: pickedFeatured,
    heroMosaicItems,
    rankedRecipes,
    rankedArticles,
  } = resolveHomepageHero({
    recipes,
    articles: snapshot.articles,
    siteConfig,
    maps: popularityMaps,
  });
  const recentRecipes = recipes.toReversed().slice(0, 12);
  const featuredRecipe = pickedFeatured ? recipeCardSummary(pickedFeatured) : undefined;
  const otherRecentRecipes = recentRecipes
    .slice(0, 8)
    .filter((recipe) => recipe.slug !== featuredRecipe?.slug)
    .map(recipeCardSummary);
  const editorPicks = buildEditorPicks({
    featuredRecipes: rankedRecipes.slice(0, 12),
    articles: rankedArticles,
    excludeRecipeSlug: featuredRecipe?.slug,
  });

  const exploreGroupsAll: ExploreGroup[] = EXPLORE_VERTICALS.flatMap((id): ExploreGroup[] => {
    const vertical = verticals.find((v) => v.id === id);
    if (!vertical) return [];
    const allInVertical = recipes.filter((recipe) => recipe.vertical === id);
    const totalCount = allInVertical.length;
    const pool = totalCount > 3 && featuredRecipe
      ? allInVertical.filter((recipe) => recipe.slug !== featuredRecipe.slug)
      : allInVertical;
    const verticalRecipes = pool.slice(-6).reverse().map(recipeCardSummary);
    return [{ vertical, recipes: verticalRecipes, totalCount }];
  });
  const nonEmptyExplore = exploreGroupsAll.filter((group) => (group.totalCount ?? 0) > 0);
  const exploreVerticals = nonEmptyExplore.length > 0 ? nonEmptyExplore : exploreGroupsAll;

  const rawSpotlight = resolveOccasionSpotlight({
    spotlight: siteConfig.occasionSpotlight,
    recipes,
    tags: snapshot.tags,
  });
  const occasionSpotlight = rawSpotlight
    ? {
        ...rawSpotlight,
        recipes: rawSpotlight.recipes.map(recipeCardSummary),
      }
    : null;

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
      <HomeScreen
        featuredRecipe={featuredRecipe}
        playlists={playlists}
        heroMosaicItems={heroMosaicItems}
        heroBelowAd={homeAds.home_hero_below[0] ?? null}
        siteConfig={siteConfig}
      />
      <HomeDynamicSections
        recentRecipes={otherRecentRecipes}
        exploreVerticals={exploreVerticals}
        editorPicks={editorPicks}
        railTopAd={homeAds.home_rail_top[0] ?? null}
        railStickyAd={homeAds.home_rail_sticky[0] ?? null}
        infeedAd={homeAds.home_infeed[0] ?? null}
        siteConfig={siteConfig}
        occasionSpotlight={occasionSpotlight}
      />
      {/* Brand Sponsors Strip (renders nothing when none active) */}
      <SponsorStrip sponsors={homeSponsors} variant="home" />
      {/* I8 — Platinum creators spotlight (renders nothing when none exist) */}
      {siteConfig.sections.showCreators && <FeaturedCreators />}
    </>
  );
}
