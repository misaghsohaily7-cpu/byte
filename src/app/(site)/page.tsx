import type { Metadata } from "next";
import { HomeScreen } from "@/screens/home-screen";
import { HomeDynamicSections, type ExploreGroup } from "@/screens/home-dynamic-sections";
import {
  getFeaturedRecipes,
  getRecentRecipes,
  getRecipesByVerticals,
  getVerticals,
} from "@/data";

/**
 * / — HOME. Server page (R2): the client screen is server-rendered to
 * real HTML (Persian default), then hydrates and flips language if the
 * visitor has saved EN. Data still comes from src/data.
 *
 * PHASE 1.3 — three dynamic sections are APPENDED below the static
 * screen (server-fetched here, revalidate: 60; rendered by the client
 * component so the language toggle keeps working):
 *   FEATURED.DB   — recipes where featured === true (4-6 cards)
 *   RECENT.TAIL   — latest 6 published recipes
 *   EXPLORE.CAT   — up to 3 recipes each from cooking / bakery / health
 * Empty data → the section is skipped entirely (graceful fallback).
 */
export const revalidate = 60;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

const EXPLORE_VERTICALS = ["cooking", "bakery", "health"] as const;

export default async function HomePage() {
  const [featuredRecipes, recentRecipes, verticals, explore] = await Promise.all([
    getFeaturedRecipes(6),
    getRecentRecipes(6),
    getVerticals(),
    getRecipesByVerticals([...EXPLORE_VERTICALS], 3),
  ]);

  const exploreVerticals = EXPLORE_VERTICALS.flatMap((id): ExploreGroup[] => {
    const vertical = verticals.find((v) => v.id === id);
    const recipes = explore[id] ?? [];
    return vertical && recipes.length > 0 ? [{ vertical, recipes }] : [];
  });

  return (
    <>
      <HomeScreen />
      <HomeDynamicSections
        featuredRecipes={featuredRecipes}
        recentRecipes={recentRecipes}
        exploreVerticals={exploreVerticals}
      />
    </>
  );
}
