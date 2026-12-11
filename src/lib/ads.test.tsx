import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { adCampaignIsScheduledActive, adCampaignWriteSchema, adSlots } from "./ads";

let mockLang: "fa" | "en" = "fa";

vi.mock("@/context/language-context", () => ({
  useLanguage: () => ({
    isFa: mockLang === "fa",
    lang: mockLang,
    t: (block: Record<string, string>, key: string) =>
      block?.[`${key}_${mockLang}`] ?? block?.[key] ?? key,
  }),
}));

import { AdSlot } from "@/components/ads/ad-slot";
import type { PublicAdBanner } from "@/lib/repositories/ads";

describe("Phase 6 Ad Engine schema & AdSlot UI", () => {
  it("accepts all 6 slots and valid /uploads + https URLs", () => {
    for (const slot of adSlots) {
      const parsed = adCampaignWriteSchema.safeParse({
        title: `Test ${slot}`,
        slot,
        imageUrl: "/uploads/banners/test.webp",
        mobileImageUrl: "https://cdn.example.com/mobile.webp",
        altFa: "بنر تبلیغاتی تست",
        altEn: "Test banner",
        targetUrl: slot === "top_leaderboard" ? "/club" : "https://partner.example.com/offer",
        sponsorName: "Byte Partner",
        badgeLabelFa: "پیشنهاد ویژه",
        badgeLabelEn: "Featured",
        active: true,
        priority: 1,
        startsAt: "2026-12-01T10:00:00.000Z",
        endsAt: "2026-12-31T10:00:00.000Z",
      });
      expect(parsed.success).toBe(true);
    }
  });

  it("rejects unsafe target URLs and invalid date windows", () => {
    for (const badTarget of [
      "javascript:alert(1)",
      "http://insecure.example.com",
      "//evil.example.com/phish",
      "data:text/html,<script>",
    ]) {
      const parsed = adCampaignWriteSchema.safeParse({
        title: "Unsafe campaign",
        slot: "top_leaderboard",
        imageUrl: "/uploads/test.webp",
        altFa: "بنر تست",
        targetUrl: badTarget,
        active: true,
        priority: 0,
      });
      expect(parsed.success).toBe(false);
    }

    const invertedDates = adCampaignWriteSchema.safeParse({
      title: "Inverted schedule",
      slot: "home_hero_below",
      imageUrl: "https://cdn.example.com/banner.webp",
      altFa: "بنر تست",
      targetUrl: "/shop",
      startsAt: "2026-12-10T10:00:00.000Z",
      endsAt: "2026-12-09T10:00:00.000Z",
    });
    expect(invertedDates.success).toBe(false);
  });

  it("evaluates ad campaign active status and time windows accurately", () => {
    const now = Date.parse("2026-12-05T12:00:00.000Z");
    expect(adCampaignIsScheduledActive({ active: false, startsAt: null, endsAt: null }, now)).toBe(false);
    expect(adCampaignIsScheduledActive({ active: true, startsAt: null, endsAt: null }, now)).toBe(true);
    expect(
      adCampaignIsScheduledActive(
        { active: true, startsAt: "2026-12-06T00:00:00.000Z", endsAt: null },
        now,
      ),
    ).toBe(false);
    expect(
      adCampaignIsScheduledActive(
        { active: true, startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-05T11:00:00.000Z" },
        now,
      ),
    ).toBe(false);
    expect(
      adCampaignIsScheduledActive(
        { active: true, startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-06T00:00:00.000Z" },
        now,
      ),
    ).toBe(true);
  });

  it("renders nothing when ad is null and builds tracking + mobile source for active ads", () => {
    mockLang = "fa";
    expect(renderToString(<AdSlot slot="top_leaderboard" ad={null} />)).toBe("");

    const externalAd: PublicAdBanner = {
      id: "ad-ext-1",
      slot: "top_leaderboard",
      imageUrl: "/uploads/hero-desktop.webp",
      mobileImageUrl: "/uploads/hero-mobile.webp",
      altFa: "آرد مخصوص پیتزا",
      altEn: "Pizza flour promo",
      targetUrl: "https://mill.example.com/flour",
      sponsorName: "آسیاب نمونه",
      badgeLabelFa: null,
      badgeLabelEn: null,
    };

    const externalHtml = renderToString(<AdSlot slot="top_leaderboard" ad={externalAd} />);
    expect(externalHtml).toContain('href="/api/ads/click/ad-ext-1"');
    expect(externalHtml).toContain('rel="sponsored noopener noreferrer"');
    expect(externalHtml).toContain('target="_blank"');
    expect(externalHtml).toContain('srcSet="/uploads/hero-mobile.webp"');
    expect(externalHtml).toContain("تبلیغ");
    expect(externalHtml).toContain("آسیاب نمونه");

    const internalAd: PublicAdBanner = {
      ...externalAd,
      id: "ad-int-2",
      slot: "home_infeed",
      mobileImageUrl: null,
      targetUrl: "/club",
      badgeLabelFa: "معرفی",
      badgeLabelEn: "Featured",
    };

    const internalHtml = renderToString(<AdSlot slot="home_infeed" ad={internalAd} />);
    expect(internalHtml).toContain('href="/api/ads/click/ad-int-2"');
    expect(internalHtml).toContain('rel="sponsored noopener noreferrer"');
    expect(internalHtml).not.toContain('target="_blank"');
    expect(internalHtml).toContain("معرفی");
  });
});
