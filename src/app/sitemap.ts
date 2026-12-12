import type { MetadataRoute } from "next";
import { getApprovedPartners, getArticles, getProducts, getRecipes, getTags, getVerticals } from "@/data";
import { db } from "@/lib/db";
import { listIndexablePublicPlaylistPages } from "@/lib/repositories/playlists";
import { liveCalculatorSlugs } from "@/lib/tools/calculator-registry";

/**
 * /sitemap.xml — lists real indexable public routes with honest lastModified
 * dates from the database, excluding empty 0-item tags and private utilities.
 */
const BASE = "https://byte.food";

function parseDate(value?: string | Date | null, fallback?: Date): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return fallback ?? new Date("2026-01-01T00:00:00.000Z");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticPaths: Array<{
    path: string;
    priority: number;
    changeFrequency: "daily" | "weekly" | "monthly";
  }> = [
    { path: "/", priority: 1, changeFrequency: "daily" },
    { path: "/recipes", priority: 0.9, changeFrequency: "daily" },
    { path: "/ingredients", priority: 0.85, changeFrequency: "weekly" },
    { path: "/videos", priority: 0.85, changeFrequency: "daily" },
    { path: "/log", priority: 0.7, changeFrequency: "weekly" },
    { path: "/playlists", priority: 0.7, changeFrequency: "weekly" },
    { path: "/tools", priority: 0.7, changeFrequency: "weekly" },
    { path: "/shop", priority: 0.7, changeFrequency: "weekly" },
    { path: "/partners", priority: 0.6, changeFrequency: "weekly" },
    { path: "/club", priority: 0.7, changeFrequency: "weekly" },
    { path: "/about", priority: 0.5, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.5, changeFrequency: "monthly" },
  ];

  const [recipes, articles, tags, products, playlists, verticals, partners, writerRows, creatorRows] =
    await Promise.all([
      getRecipes(),
      getArticles(),
      getTags(),
      getProducts(),
      listIndexablePublicPlaylistPages(),
      getVerticals(),
      getApprovedPartners(),
      db.user.findMany({
        where: { slug: { not: null }, isActive: true },
        select: { slug: true, updatedAt: true },
      }),
      db.user.findMany({
        where: { instagramHandle: { not: null }, creatorEnabled: true, isActive: true },
        select: { instagramHandle: true, updatedAt: true },
      }),
    ]);

  const usedTagSlugs = new Set<string>();
  for (const r of recipes) for (const t of r.tags) usedTagSlugs.add(t);
  for (const a of articles) for (const t of a.tags) usedTagSlugs.add(t);
  for (const p of products) for (const t of p.tags) usedTagSlugs.add(t);

  const nonEmptyTags = tags.filter((tag) => usedTagSlugs.has(tag.slug));

  const latestCatalogTime = Math.max(
    Date.parse("2026-01-01T00:00:00.000Z"),
    ...recipes.map((r) => Date.parse(r.updated_at ?? "") || 0),
    ...articles.map((a) => Date.parse(a.updated_at ?? "") || 0),
    ...products.map((p) => Date.parse(p.updated_at ?? "") || 0),
    ...playlists.map((pl) => Date.parse(pl.updatedAt ?? "") || 0),
  );
  const catalogLastModified = new Date(latestCatalogTime);

  return [
    ...staticPaths.map((entry) => ({
      url: `${BASE}${entry.path}`,
      lastModified: catalogLastModified,
      changeFrequency: entry.changeFrequency,
      priority: entry.priority,
    })),
    ...liveCalculatorSlugs().map((slug) => ({
      url: `${BASE}/tools/${encodeURIComponent(slug)}`,
      lastModified: catalogLastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...verticals.map((vertical) => ({
      url: `${BASE}/worlds/${encodeURIComponent(vertical.id)}`,
      lastModified: catalogLastModified,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...recipes.map((recipe) => ({
      url: `${BASE}/recipes/${encodeURIComponent(recipe.slug)}`,
      lastModified: parseDate(recipe.updated_at, catalogLastModified),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    ...recipes.flatMap((recipe) =>
      recipe.variations.map((variation) => ({
        url: `${BASE}/recipes/${encodeURIComponent(recipe.slug)}/${encodeURIComponent(variation.slug)}`,
        lastModified: parseDate(recipe.updated_at, catalogLastModified),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ),
    ...articles.map((article) => ({
      url: `${BASE}/log/${encodeURIComponent(article.slug)}`,
      lastModified: parseDate(article.updated_at ?? article.publish_date, catalogLastModified),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...playlists.map((playlist) => ({
      url: `${BASE}/playlists/${encodeURIComponent(playlist.slug)}`,
      lastModified: parseDate(playlist.updatedAt, catalogLastModified),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...nonEmptyTags.map((tag) => ({
      url: `${BASE}/tags/${encodeURIComponent(tag.slug)}`,
      lastModified: catalogLastModified,
      changeFrequency: "weekly" as const,
      priority: 0.5,
    })),
    ...products.map((product) => ({
      url: `${BASE}/shop/${encodeURIComponent(product.slug)}`,
      lastModified: parseDate(product.updated_at, catalogLastModified),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...partners.map((partner) => ({
      url: `${BASE}/partners/${encodeURIComponent(partner.slug)}`,
      lastModified: catalogLastModified,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...writerRows
      .filter((w): w is { slug: string; updatedAt: Date } => Boolean(w.slug))
      .map((writer) => ({
        url: `${BASE}/writers/${encodeURIComponent(writer.slug)}`,
        lastModified: writer.updatedAt,
        changeFrequency: "monthly" as const,
        priority: 0.5,
      })),
    ...creatorRows
      .filter((c): c is { instagramHandle: string; updatedAt: Date } => Boolean(c.instagramHandle))
      .map((creator) => ({
        url: `${BASE}/creators/${encodeURIComponent(creator.instagramHandle)}`,
        lastModified: creator.updatedAt,
        changeFrequency: "weekly" as const,
        priority: 0.6,
      })),
  ];
}
