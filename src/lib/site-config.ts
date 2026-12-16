import { cache } from "react";
import { z } from "zod";
import { db } from "@/lib/db";
import { withMemoryCache } from "@/lib/memory-cache";
import { seasonalThemeIds } from "@/lib/seasonal-themes";

export const SITE_CONFIG_KEY = "site_config_v1";

function isSafeLink(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return true;
  try {
    const url = new URL(trimmed);
    return url.protocol === "https:";
  } catch {
    return false;
  }
}

const safeLinkSchema = z
  .string()
  .trim()
  .max(500)
  .default("")
  .refine(isSafeLink, "link_must_be_site_path_or_https");

const safeExternalHttpsSchema = z
  .string()
  .trim()
  .max(500)
  .default("")
  .refine((value) => {
    if (!value) return true;
    try {
      return new URL(value).protocol === "https:";
    } catch {
      return false;
    }
  }, "url_must_be_https");

export const announcementToneValues = ["mustard", "brand", "ink", "leaf"] as const;
export type AnnouncementTone = (typeof announcementToneValues)[number];

export const siteConfigSchema = z.object({
  announcement: z.object({
    enabled: z.boolean().default(false),
    textFa: z.string().trim().max(160).default(""),
    textEn: z.string().trim().max(160).default(""),
    href: safeLinkSchema,
    tone: z.enum(announcementToneValues).default("mustard"),
  }),
  hero: z.object({
    kickerFa: z.string().trim().max(80).default(""),
    kickerEn: z.string().trim().max(80).default(""),
    titleFa: z.string().trim().max(120).default(""),
    titleEn: z.string().trim().max(120).default(""),
    subFa: z.string().trim().max(320).default(""),
    subEn: z.string().trim().max(320).default(""),
    quickChipsFa: z.array(z.string().trim().min(1).max(32)).max(8).default([]),
    quickChipsEn: z.array(z.string().trim().min(1).max(32)).max(8).default([]),
    mode: z.enum(["popular", "manual"]).default("popular"),
    featuredRecipeSlug: z.string().trim().max(120).default(""),
    featuredBadgeFa: z.string().trim().max(60).default(""),
    featuredBadgeEn: z.string().trim().max(60).default(""),
    mosaicItems: z.array(z.string().trim().min(3).max(160)).max(4).default([]),
  }),
  sections: z.object({
    showMosaic: z.boolean().default(true),
    showPlaylists: z.boolean().default(true),
    showPortalFeed: z.boolean().default(true),
    showShop: z.boolean().default(true),
    showTools: z.boolean().default(true),
    showCreators: z.boolean().default(true),
  }),
  footer: z.object({
    taglineFa: z.string().trim().max(200).default(""),
    taglineEn: z.string().trim().max(200).default(""),
    instagramUrl: safeExternalHttpsSchema,
    telegramUrl: safeExternalHttpsSchema,
    youtubeUrl: safeExternalHttpsSchema,
    supportEmail: z
      .string()
      .trim()
      .max(120)
      .default("")
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "invalid_email"),
    supportPhone: z.string().trim().max(40).default(""),
  }),
  seasonal: z
    .object({
      theme: z.enum(seasonalThemeIds).catch("none").default("none"),
      showBanner: z.boolean().default(true),
      showEffects: z.boolean().default(true),
      customMessageFa: z.string().trim().max(160).default(""),
      customMessageEn: z.string().trim().max(160).default(""),
      ctaHref: safeLinkSchema,
    })
    .default({
      theme: "none",
      showBanner: true,
      showEffects: true,
      customMessageFa: "",
      customMessageEn: "",
      ctaHref: "",
    }),
  occasionSpotlight: z
    .object({
      enabled: z.boolean().default(false),
      tagSlug: z.string().trim().max(80).default(""),
      titleFa: z.string().trim().max(120).default(""),
      titleEn: z.string().trim().max(120).default(""),
      subtitleFa: z.string().trim().max(240).default(""),
      subtitleEn: z.string().trim().max(240).default(""),
      badgeFa: z.string().trim().max(60).default(""),
      badgeEn: z.string().trim().max(60).default(""),
      maxItems: z.number().int().min(2).max(12).default(6),
      tone: z.enum(announcementToneValues).default("brand"),
    })
    .default({
      enabled: false,
      tagSlug: "",
      titleFa: "",
      titleEn: "",
      subtitleFa: "",
      subtitleEn: "",
      badgeFa: "",
      badgeEn: "",
      maxItems: 6,
      tone: "brand",
    }),
  discovery: z
    .object({
      showOccasionsSection: z.boolean().default(true),
      homeOccasionSlugs: z.array(z.string().trim().min(1).max(80)).max(12).default([]),
      menuOccasionSlugs: z.array(z.string().trim().min(1).max(80)).max(24).default([]),
      menuCuisineSlugs: z.array(z.string().trim().min(1).max(80)).max(24).default([]),
    })
    .default({
      showOccasionsSection: true,
      homeOccasionSlugs: [],
      menuOccasionSlugs: [],
      menuCuisineSlugs: [],
    }),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type OccasionSpotlightConfig = SiteConfig["occasionSpotlight"];
export type DiscoveryConfig = SiteConfig["discovery"];

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  announcement: {
    enabled: false,
    textFa: "",
    textEn: "",
    href: "",
    tone: "mustard",
  },
  hero: {
    kickerFa: "",
    kickerEn: "",
    titleFa: "",
    titleEn: "",
    subFa: "",
    subEn: "",
    quickChipsFa: [],
    quickChipsEn: [],
    mode: "popular",
    featuredRecipeSlug: "",
    featuredBadgeFa: "",
    featuredBadgeEn: "",
    mosaicItems: [],
  },
  sections: {
    showMosaic: true,
    showPlaylists: true,
    showPortalFeed: true,
    showShop: true,
    showTools: true,
    showCreators: true,
  },
  footer: {
    taglineFa: "",
    taglineEn: "",
    instagramUrl: "",
    telegramUrl: "",
    youtubeUrl: "",
    supportEmail: "",
    supportPhone: "",
  },
  seasonal: {
    theme: "none",
    showBanner: true,
    showEffects: true,
    customMessageFa: "",
    customMessageEn: "",
    ctaHref: "",
  },
  occasionSpotlight: {
    enabled: false,
    tagSlug: "",
    titleFa: "",
    titleEn: "",
    subtitleFa: "",
    subtitleEn: "",
    badgeFa: "",
    badgeEn: "",
    maxItems: 6,
    tone: "brand",
  },
  discovery: {
    showOccasionsSection: true,
    homeOccasionSlugs: [],
    menuOccasionSlugs: [],
    menuCuisineSlugs: [],
  },
};

export function parseSiteConfig(raw: unknown): SiteConfig {
  let candidate: unknown = raw;
  if (typeof raw === "string") {
    try {
      candidate = JSON.parse(raw);
    } catch {
      return DEFAULT_SITE_CONFIG;
    }
  }
  const parsed = siteConfigSchema.safeParse(candidate);
  return parsed.success ? parsed.data : DEFAULT_SITE_CONFIG;
}

export const getSiteConfig = cache(async (): Promise<SiteConfig> => {
  return withMemoryCache("site:config:v1", 60_000, async () => {
    try {
      const row = await db.setting.findUnique({
        where: { key: SITE_CONFIG_KEY },
        select: { value: true },
      });
      if (!row?.value) return DEFAULT_SITE_CONFIG;
      return parseSiteConfig(row.value);
    } catch {
      return DEFAULT_SITE_CONFIG;
    }
  });
});

export async function saveSiteConfig(config: SiteConfig): Promise<void> {
  const normalized = siteConfigSchema.parse(config);
  await db.setting.upsert({
    where: { key: SITE_CONFIG_KEY },
    create: { key: SITE_CONFIG_KEY, value: JSON.stringify(normalized) },
    update: { value: JSON.stringify(normalized) },
  });
}
