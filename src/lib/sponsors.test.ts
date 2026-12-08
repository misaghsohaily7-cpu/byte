import { describe, expect, it } from "vitest";
import {
  computeSponsorStats,
  sortSponsors,
  sponsorIsScheduledActive,
  sponsorWriteSchema,
  toPublicSponsor,
  type SponsorRecord,
} from "./sponsors";

describe("Sponsors schema, projection & scheduling", () => {
  it("validates bilingual sponsor inputs, rejects unsafe links, and checks schedule windows", () => {
    const valid = sponsorWriteSchema.safeParse({
      nameFa: "برشته کاری قهوه بایت",
      nameEn: "BYTE Roastery",
      taglineFa: "تامین‌کننده رسمی قهوه تخصصی",
      tier: "platinum",
      logoUrl: "/uploads/sponsors/roastery.png",
      targetUrl: "https://roastery.example.com",
      placements: ["home_strip", "footer_bar"],
      active: true,
      priority: 1,
      contactEmail: "partner@roastery.example.com",
    });
    expect(valid.success).toBe(true);

    const badTarget = sponsorWriteSchema.safeParse({
      nameFa: "تست",
      tier: "gold",
      logoUrl: "/uploads/logo.png",
      targetUrl: "javascript:alert(1)",
      placements: ["home_strip"],
    });
    expect(badTarget.success).toBe(false);

    const badWindow = sponsorWriteSchema.safeParse({
      nameFa: "تست",
      tier: "silver",
      logoUrl: "/uploads/logo.png",
      targetUrl: "/shop",
      placements: ["home_strip"],
      startsAt: "2026-12-10T10:00:00.000Z",
      endsAt: "2026-12-09T10:00:00.000Z",
    });
    expect(badWindow.success).toBe(false);

    const now = Date.parse("2026-12-05T12:00:00.000Z");
    expect(sponsorIsScheduledActive({ active: false, startsAt: null, endsAt: null }, now)).toBe(false);
    expect(sponsorIsScheduledActive({ active: true, startsAt: null, endsAt: null }, now)).toBe(true);
    expect(
      sponsorIsScheduledActive(
        { active: true, startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-06T00:00:00.000Z" },
        now,
      ),
    ).toBe(true);
    expect(
      sponsorIsScheduledActive(
        { active: true, startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2026-12-05T11:00:00.000Z" },
        now,
      ),
    ).toBe(false);
  });

  it("sorts sponsors by tier rank and strips internal CRM fields from public projection", () => {
    const base: Omit<SponsorRecord, "id" | "tier" | "priority"> = {
      nameFa: "برند",
      nameEn: "Brand",
      taglineFa: null,
      taglineEn: null,
      logoUrl: "/uploads/b.png",
      targetUrl: "https://brand.example.com",
      badgeFa: null,
      badgeEn: null,
      placements: ["home_strip"],
      active: true,
      startsAt: null,
      endsAt: null,
      contactName: "Secret Agent",
      contactEmail: "secret@brand.example.com",
      notes: "Internal deal rate 50M",
      clicks: 14,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-05T00:00:00.000Z",
    };

    const sorted = sortSponsors([
      { ...base, id: "s1", tier: "silver", priority: 0 },
      { ...base, id: "p1", tier: "platinum", priority: 5 },
      { ...base, id: "g1", tier: "gold", priority: 1 },
    ]);
    expect(sorted.map((s) => s.id)).toEqual(["p1", "g1", "s1"]);

    const pub = toPublicSponsor(sorted[0]) as Record<string, unknown>;
    expect(pub.id).toBe("p1");
    expect(pub.contactEmail).toBeUndefined();
    expect(pub.contactName).toBeUndefined();
    expect(pub.notes).toBeUndefined();
    expect(pub.clicks).toBeUndefined();

    const stats = computeSponsorStats(sorted);
    expect(stats.total).toBe(3);
    expect(stats.totalClicks).toBe(42);
    expect(stats.byTier.platinum).toBe(1);
    expect(stats.byTier.gold).toBe(1);
    expect(stats.byTier.silver).toBe(1);
  });
});
