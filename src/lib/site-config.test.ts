import { describe, expect, it } from "vitest";
import { DEFAULT_SITE_CONFIG, parseSiteConfig, siteConfigSchema } from "./site-config";

describe("site-config no-code settings", () => {
  it("accepts valid bilingual announcement, hero, section toggles, and social URLs", () => {
    const parsed = siteConfigSchema.safeParse({
      announcement: {
        enabled: true,
        textFa: "تخفیف ویژه هفته نان خانگی",
        textEn: "Home bread week sale",
        href: "/shop",
        tone: "mustard",
      },
      hero: {
        kickerFa: "آزمایشگاه آشپزی",
        kickerEn: "CULINARY LAB",
        titleFa: "آشپزی دقیق و علمی",
        titleEn: "Precision Cooking",
        subFa: "دستورهای تست‌شده",
        subEn: "Tested recipes",
        quickChipsFa: ["نان", "پیتزا"],
        quickChipsEn: ["Bread", "Pizza"],
      },
      sections: {
        showMosaic: true,
        showPlaylists: true,
        showPortalFeed: false,
        showShop: true,
        showTools: true,
        showCreators: false,
      },
      footer: {
        taglineFa: "مرجع تخصصی نان و قهوه",
        taglineEn: "Baking & Coffee Lab",
        instagramUrl: "https://instagram.com/byte.food",
        telegramUrl: "https://t.me/bytefood",
        youtubeUrl: "",
        supportEmail: "hello@byte.food",
        supportPhone: "021-88880000",
      },
    });

    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.announcement.href).toBe("/shop");
    expect(parsed.data.sections.showPortalFeed).toBe(false);
    expect(parsed.data.hero.quickChipsFa).toEqual(["نان", "پیتزا"]);
    expect(parsed.data.hero.mode).toBe("popular");
    expect(parsed.data.hero.featuredRecipeSlug).toBe("");
    expect(parsed.data.hero.mosaicItems).toEqual([]);
  });

  it("preserves manual hero curation mode, featured slug, and mosaic slots", () => {
    const curated = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      hero: {
        ...DEFAULT_SITE_CONFIG.hero,
        mode: "manual",
        featuredRecipeSlug: "sourdough-country-loaf",
        mosaicItems: ["recipe:pizza-margherita", "article:what-is-hydration"],
      },
    });
    expect(curated.success).toBe(true);
    if (!curated.success) return;
    expect(curated.data.hero.mode).toBe("manual");
    expect(curated.data.hero.featuredRecipeSlug).toBe("sourdough-country-loaf");
    expect(curated.data.hero.mosaicItems).toHaveLength(2);
  });

  it("rejects unsafe javascript: or http: links and falls back safely on malformed JSON", () => {
    const badAnnouncement = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      announcement: {
        ...DEFAULT_SITE_CONFIG.announcement,
        enabled: true,
        textFa: "کلیک کن",
        href: "javascript:alert(1)",
      },
    });
    expect(badAnnouncement.success).toBe(false);

    const badInstagram = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      footer: {
        ...DEFAULT_SITE_CONFIG.footer,
        instagramUrl: "http://insecure.example.com",
      },
    });
    expect(badInstagram.success).toBe(false);

    expect(parseSiteConfig("{not valid json")).toEqual(DEFAULT_SITE_CONFIG);
    expect(parseSiteConfig(null)).toEqual(DEFAULT_SITE_CONFIG);
  });

  it("defaults seasonal theme to none, accepts valid seasonal outfits, and blocks unsafe ctaHref", () => {
    const parsedDefault = siteConfigSchema.safeParse(DEFAULT_SITE_CONFIG);
    expect(parsedDefault.success).toBe(true);
    if (parsedDefault.success) {
      expect(parsedDefault.data.seasonal.theme).toBe("none");
    }

    const nowruz = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      seasonal: {
        theme: "nowruz",
        showBanner: true,
        showEffects: true,
        customMessageFa: "نوروز مبارک",
        customMessageEn: "Happy Nowruz",
        ctaHref: "/playlists",
      },
    });
    expect(nowruz.success).toBe(true);

    const badCta = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      seasonal: {
        ...DEFAULT_SITE_CONFIG.seasonal,
        theme: "valentine",
        ctaHref: "javascript:alert(1)",
      },
    });
    expect(badCta.success).toBe(false);
  });

  it("defaults occasionSpotlight & discovery for legacy configs and validates custom values", () => {
    const {
      seasonal: _seasonal,
      occasionSpotlight: _occ,
      discovery: _disc,
      ...legacyPayload
    } = DEFAULT_SITE_CONFIG;
    void _seasonal;
    void _occ;
    void _disc;
    const legacyParsed = siteConfigSchema.safeParse(legacyPayload);
    expect(legacyParsed.success).toBe(true);
    if (legacyParsed.success) {
      expect(legacyParsed.data.occasionSpotlight).toEqual(DEFAULT_SITE_CONFIG.occasionSpotlight);
      expect(legacyParsed.data.discovery).toEqual(DEFAULT_SITE_CONFIG.discovery);
    }

    const activeSpotlight = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      occasionSpotlight: {
        enabled: true,
        tagSlug: "christmas",
        titleFa: "دستورهای کریسمسی",
        titleEn: "Christmas Recipes",
        subtitleFa: "شیرینی و شام شب کریسمس",
        subtitleEn: "Festive bakes and roasts",
        badgeFa: "مناسبت ویژه",
        badgeEn: "Featured Occasion",
        maxItems: 6,
        tone: "leaf",
      },
      discovery: {
        showOccasionsSection: true,
        homeOccasionSlugs: ["christmas", "nowruz", "banquet"],
        menuOccasionSlugs: ["christmas", "yalda", "weeknight"],
        menuCuisineSlugs: ["iranian", "italian", "lebanese"],
      },
    });
    expect(activeSpotlight.success).toBe(true);
    if (activeSpotlight.success) {
      expect(activeSpotlight.data.occasionSpotlight.enabled).toBe(true);
      expect(activeSpotlight.data.occasionSpotlight.tagSlug).toBe("christmas");
      expect(activeSpotlight.data.discovery.homeOccasionSlugs).toEqual(["christmas", "nowruz", "banquet"]);
    }

    const badMin = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      occasionSpotlight: { ...DEFAULT_SITE_CONFIG.occasionSpotlight, maxItems: 0 },
    });
    expect(badMin.success).toBe(false);

    const badMax = siteConfigSchema.safeParse({
      ...DEFAULT_SITE_CONFIG,
      occasionSpotlight: { ...DEFAULT_SITE_CONFIG.occasionSpotlight, maxItems: 99 },
    });
    expect(badMax.success).toBe(false);
  });
});
