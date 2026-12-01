import { describe, expect, it } from "vitest";
import {
  buildPageMetadata,
  DEFAULT_OG_IMAGE,
  DEFAULT_SITE_DESCRIPTION,
  normalizeMetaDescription,
  resolveListingSeoState,
  resolveSocialImageUrl,
} from "./metadata";

describe("normalizeMetaDescription", () => {
  it("falls back when empty and truncates cleanly at a word boundary within 160 chars", () => {
    expect(normalizeMetaDescription("  ", null)).toBe(DEFAULT_SITE_DESCRIPTION);
    const long =
      "این یک متن بسیار طولانی برای آزمایش برش دقیق توضیحات متا است که باید در انتهای کلمه و بدون قطع شدن وسط واژه کوتاه شود تا گوگل اسنیپت تمیز و خوانایی نشان دهد و ادامه یابد.";
    const cut = normalizeMetaDescription(long, null, 160);
    expect(cut.length).toBeLessThanOrEqual(160);
    expect(cut.endsWith("…")).toBe(true);
    expect(cut).not.toContain(" …");
  });
});

describe("resolveSocialImageUrl", () => {
  it("falls back to PNG OG image when absent or SVG, and preserves raster URLs", () => {
    expect(resolveSocialImageUrl(null)).toBe(DEFAULT_OG_IMAGE);
    expect(resolveSocialImageUrl("")).toBe(DEFAULT_OG_IMAGE);
    expect(resolveSocialImageUrl("/img/cold-fermentation.svg")).toBe(DEFAULT_OG_IMAGE);
    expect(resolveSocialImageUrl("/uploads/bread.webp")).toBe("/uploads/bread.webp");
    expect(resolveSocialImageUrl("https://www.themealdb.com/images/x.jpg")).toBe("https://www.themealdb.com/images/x.jpg");
  });
});

describe("buildPageMetadata", () => {
  it("always emits full openGraph, twitter, locale, and canonical without shallow wiping", () => {
    const meta = buildPageMetadata({
      title: "نان سنگک",
      description: "دستور کامل نان سنگک خانگی با استارتر طبیعی.",
      canonical: "/recipes/sangak",
      image: "/img/sangak.svg",
      ogType: "article",
    });

    expect(meta.alternates?.canonical).toBe("/recipes/sangak");
    expect(meta.robots).toEqual({ index: true, follow: true });
    expect(meta.openGraph).toMatchObject({
      type: "article",
      title: "نان سنگک | BYTE",
      url: "/recipes/sangak",
      siteName: "BYTE",
      locale: "fa_IR",
      alternateLocale: ["en_US"],
    });
    expect((meta.openGraph?.images as Array<{ url: string }>)[0].url).toBe(DEFAULT_OG_IMAGE);
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      title: "نان سنگک | BYTE",
      images: [DEFAULT_OG_IMAGE],
    });
  });

  it("supports explicit noindex routes cleanly", () => {
    const meta = buildPageMetadata({
      title: "جستجو",
      description: "جستجو در دستورها",
      canonical: "/search",
      noIndex: true,
    });
    expect(meta.robots).toEqual({ index: false, follow: true });
  });

  it("separates clean pagination canonicals from noindex filter facets", () => {
    expect(resolveListingSeoState("/recipes", {}, ["vertical", "q"])).toEqual({
      canonical: "/recipes",
      noIndex: false,
    });
    expect(resolveListingSeoState("/recipes", { page: "2" }, ["vertical", "q"])).toEqual({
      canonical: "/recipes?page=2",
      noIndex: false,
    });
    expect(resolveListingSeoState("/recipes", { vertical: "cooking", page: "2" }, ["vertical", "q"])).toEqual({
      canonical: null,
      noIndex: true,
    });
  });
});
