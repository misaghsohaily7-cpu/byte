import type { MetadataRoute } from "next";
import { getRecipes } from "@/data";

/**
 * /sitemap.xml (R2 rule 4). Lists real indexable routes. Content pages
 * come from src/data; per-batch additions (variations, articles, tags)
 * land as those routes migrate. Utility pages (search/favorites/login)
 * are intentionally excluded — they are not indexable content.
 */
const BASE = "https://byte.food";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticPaths: Array<{
    path: string;
    priority: number;
    changeFrequency: "daily" | "weekly" | "monthly";
  }> = [
    { path: "/", priority: 1, changeFrequency: "daily" },
    { path: "/recipes", priority: 0.9, changeFrequency: "daily" },
    { path: "/log", priority: 0.7, changeFrequency: "weekly" },
    { path: "/tools", priority: 0.6, changeFrequency: "weekly" },
    { path: "/shop", priority: 0.7, changeFrequency: "weekly" },
    { path: "/about", priority: 0.5, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.5, changeFrequency: "monthly" },
  ];

  return [
    ...staticPaths.map((entry) => ({
      url: `${BASE}${entry.path}`,
      lastModified: new Date(),
      changeFrequency: entry.changeFrequency,
      priority: entry.priority,
    })),
    ...getRecipes().map((recipe) => ({
      url: `${BASE}/recipes/${recipe.slug}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
