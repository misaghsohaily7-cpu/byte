import type { MetadataRoute } from "next";
import { getArticles, getProducts, getRecipes, getTags, getVerticals } from "@/data";
import { listIndexablePublicPlaylistPages } from "@/lib/repositories/playlists";
import { liveCalculatorSlugs } from "@/lib/tools/calculator-registry";

/**
 * /sitemap.xml (R2 rule 4). Lists real indexable routes. Content pages
 * come from src/data; per-batch additions land as those routes migrate
 * (Batch A: families · Batch B: variations/articles/tags · R5a item 2:
 * pantry item details). Utility pages (search/favorites/login) are
 * intentionally excluded — not indexable.
 */
const BASE = "https://byte.food";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths: Array<{
    path: string;
    priority: number;
    changeFrequency: "daily" | "weekly" | "monthly";
  }> = [
    { path: "/", priority: 1, changeFrequency: "daily" },
    { path: "/recipes", priority: 0.9, changeFrequency: "daily" },
    { path: "/log", priority: 0.7, changeFrequency: "weekly" },
    { path: "/playlists", priority: 0.7, changeFrequency: "weekly" },
    { path: "/tools", priority: 0.6, changeFrequency: "weekly" },
    { path: "/shop", priority: 0.7, changeFrequency: "weekly" },
    { path: "/about", priority: 0.5, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.5, changeFrequency: "monthly" },
  ];

  const [recipes, articles, tags, products, playlists, verticals] = await Promise.all([
    getRecipes(),
    getArticles(),
    getTags(),
    getProducts(),
    listIndexablePublicPlaylistPages(),
    getVerticals(),
  ]);

  return [
    ...staticPaths.map((entry) => ({
      url: `${BASE}${entry.path}`,
      lastModified: new Date(),
      changeFrequency: entry.changeFrequency,
      priority: entry.priority,
    })),
    ...liveCalculatorSlugs().map((slug) => ({
      url: `${BASE}/tools/${slug}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
    ...verticals.map((vertical) => ({
      url: `${BASE}/worlds/${encodeURIComponent(vertical.id)}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...recipes.map((recipe) => ({
      url: `${BASE}/recipes/${recipe.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    /* Batch B — variation pages (deep, recipe-level pages) */
    ...recipes.flatMap((recipe) =>
      recipe.variations.map((variation) => ({
        url: `${BASE}/recipes/${recipe.slug}/${variation.slug}`,
        lastModified: new Date(),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ),
    /* Batch B — LOG notes */
    ...articles.map((article) => ({
      url: `${BASE}/log/${article.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...playlists.map((playlist) => ({
      url: `${BASE}/playlists/${playlist.slug}`,
      lastModified: new Date(playlist.updatedAt),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    /* Batch B — tag aggregates */
    ...tags.map((tag) => ({
      url: `${BASE}/tags/${tag.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    /* R5a item 2 — pantry item details (published only, mirrors /shop) */
    ...products.map((product) => ({
      url: `${BASE}/shop/${product.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
