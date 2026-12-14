import type { Metadata } from "next";

export const SITE_URL = "https://byte.food";
export const SITE_NAME = "BYTE";
export const DEFAULT_OG_IMAGE = "/opengraph-image";
export const DEFAULT_OG_ALT = "BYTE — فرهنگ آشپزی و غذای مدرن | Digital Food Culture";
export const DEFAULT_SITE_DESCRIPTION =
  "بایت (BYTE)؛ مرجع دوزبانهٔ دستور پخت‌های دقیق با درصد نانوایی، ماشین‌حساب‌های تخمیر و قهوه، مقاله‌های علمی آشپزی و فروشگاه ابزار و تجهیزات.";

const SVG_EXT_RE = /\.svg(?:\?.*)?$/i;

export function cleanMetaText(value?: string | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export function isSvgAsset(src?: string | null): boolean {
  return SVG_EXT_RE.test(cleanMetaText(src));
}

/**
 * Truncates meta descriptions cleanly at a word boundary inside Google SERP limits
 * while falling back cleanly when editorial copy is missing.
 */
export function normalizeMetaDescription(
  primary?: string | null,
  fallback?: string | null,
  maxLen = 160,
): string {
  const first = cleanMetaText(primary);
  const second = cleanMetaText(fallback);
  const text = first || second || DEFAULT_SITE_DESCRIPTION;
  if (text.length <= maxLen) return text;
  const hardCut = text.slice(0, maxLen - 1).trim();
  const lastSpace = hardCut.lastIndexOf(" ");
  const boundary = lastSpace >= Math.floor(maxLen * 0.55) ? hardCut.slice(0, lastSpace) : hardCut;
  return `${boundary.replace(/[،,.;:!?؛\-–—\s]+$/, "")}…`;
}

/**
 * Picks a social-crawler-safe raster preview image (JPEG/PNG/WebP or generated
 * /opengraph-image PNG fallback when source is absent or SVG).
 */
export function resolveSocialImageUrl(image?: string | null): string {
  const clean = cleanMetaText(image);
  if (!clean || isSvgAsset(clean)) return DEFAULT_OG_IMAGE;
  return clean;
}

export function buildSocialImages(image?: string | null, alt = DEFAULT_OG_ALT) {
  const url = resolveSocialImageUrl(image);
  const isDefault = url === DEFAULT_OG_IMAGE;
  return [
    {
      url,
      ...(isDefault ? { width: 1200, height: 630 } : {}),
      alt: cleanMetaText(alt) || DEFAULT_OG_ALT,
    },
  ];
}

export interface PageMetadataInput {
  title: NonNullable<Metadata["title"]>;
  socialTitle?: string;
  description?: string | null;
  fallbackDescription?: string | null;
  canonical?: string | null;
  image?: string | null;
  imageAlt?: string;
  ogType?: "website" | "article" | "profile";
  index?: boolean;
  follow?: boolean;
  noIndex?: boolean;
}

function resolveSocialTitle(title: NonNullable<Metadata["title"]>, override?: string): string {
  if (override?.trim()) return override.trim();
  if (typeof title === "string") {
    return /\bBYTE\b/.test(title) ? title : `${title} | BYTE`;
  }
  if ("absolute" in title && title.absolute) return title.absolute;
  if ("default" in title && title.default) return title.default;
  return DEFAULT_OG_ALT;
}

/**
 * Shared metadata builder so child routes never accidentally wipe parent
 * OpenGraph, Twitter, locale, canonical, or robots defaults.
 */
export function buildPageMetadata(input: PageMetadataInput): Metadata {
  const description = normalizeMetaDescription(input.description, input.fallbackDescription);
  const socialTitle = resolveSocialTitle(input.title, input.socialTitle);
  const images = buildSocialImages(input.image, input.imageAlt ?? socialTitle);
  const shouldIndex = !input.noIndex && input.index !== false;
  const shouldFollow = input.follow !== false;

  return {
    title: input.title,
    description,
    ...(input.canonical ? { alternates: { canonical: input.canonical } } : {}),
    robots: { index: shouldIndex, follow: shouldFollow },
    openGraph: {
      type: input.ogType ?? "website",
      title: socialTitle,
      description,
      ...(input.canonical ? { url: input.canonical } : {}),
      siteName: SITE_NAME,
      locale: "fa_IR",
      alternateLocale: ["en_US"],
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: socialTitle,
      description,
      images: images.map((img) => img.url),
    },
  };
}

/**
 * Resolves canonical + indexing policy for filterable, paginated directories:
 * facets stay `noindex, follow` without conflicting canonicals, while clean
 * pagination pages stay self-canonical and crawlable.
 */
export function resolveListingSeoState(
  basePath: string,
  searchParams: Record<string, string | string[] | undefined>,
  facetKeys: readonly string[],
): { canonical: string | null; noIndex: boolean } {
  const hasFacet = facetKeys.some((key) => {
    const raw = searchParams[key];
    const values = Array.isArray(raw) ? raw : [raw];
    return values.some((val) => Boolean(val && val.trim()));
  });
  if (hasFacet) return { canonical: null, noIndex: true };

  const rawPage = searchParams.page;
  const pageText = Array.isArray(rawPage) ? rawPage[0] : rawPage;
  const parsedPage = Number.parseInt((pageText ?? "").trim(), 10);
  const pageNum = Number.isFinite(parsedPage) && parsedPage > 1 ? parsedPage : 1;
  return {
    canonical: pageNum > 1 ? `${basePath}?page=${pageNum}` : basePath,
    noIndex: false,
  };
}
