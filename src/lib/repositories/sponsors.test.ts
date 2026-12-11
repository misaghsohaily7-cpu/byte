import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SponsorRecord } from "@/lib/sponsors";

const mocks = vi.hoisted(() => ({
  settingFindUnique: vi.fn(),
  settingFindMany: vi.fn(),
  settingUpsert: vi.fn(),
  settingDeleteMany: vi.fn(),
  executeRaw: vi.fn(),
  bumpMemoryCacheVersion: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    setting: {
      findUnique: mocks.settingFindUnique,
      findMany: mocks.settingFindMany,
      upsert: mocks.settingUpsert,
      deleteMany: mocks.settingDeleteMany,
    },
    $executeRaw: mocks.executeRaw,
  },
}));

vi.mock("@/lib/memory-cache", () => ({
  bumpMemoryCacheVersion: mocks.bumpMemoryCacheVersion,
  withMemoryCache: async <T>(_key: string, _ttlMs: number, loader: () => Promise<T>) => loader(),
}));

import {
  deleteAdminSponsor,
  listAdminSponsors,
  recordSponsorClick,
  recordSponsorImpression,
  SPONSOR_CLICKS_KEY_PREFIX,
  SPONSOR_IMPRESSIONS_KEY_PREFIX,
  SPONSORS_SETTING_KEY,
  updateAdminSponsor,
} from "./sponsors";

function makeSponsor(overrides: Partial<SponsorRecord> = {}): SponsorRecord {
  return {
    id: "sp-1",
    nameFa: "حامی تست",
    nameEn: "Test Sponsor",
    taglineFa: null,
    taglineEn: null,
    tier: "gold",
    logoUrl: "/uploads/logo.png",
    targetUrl: "https://example.com/promo",
    badgeFa: null,
    badgeEn: null,
    placements: ["home_strip"],
    active: true,
    priority: 1,
    startsAt: null,
    endsAt: null,
    contactName: null,
    contactEmail: null,
    notes: null,
    clicks: 5,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-05T00:00:00.000Z",
    ...overrides,
  };
}

describe("sponsors repository click tracking & caching", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("increments sponsor clicks via atomic Setting upsert without wiping global L1 cache", async () => {
    const sponsor = makeSponsor({ id: "sp-atomic", targetUrl: "https://roastery.example.com" });
    mocks.settingFindUnique.mockResolvedValueOnce({ value: JSON.stringify([sponsor]) });
    mocks.executeRaw.mockResolvedValueOnce(1);

    const target = await recordSponsorClick("sp-atomic");

    expect(target).toBe("https://roastery.example.com");
    expect(mocks.executeRaw).toHaveBeenCalledTimes(1);
    const [sqlStrings, ...values] = mocks.executeRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(sqlStrings.join("")).toContain('INSERT INTO "Setting"');
    expect(sqlStrings.join("")).toContain("ON CONFLICT (key) DO UPDATE");
    expect(values).toEqual([`${SPONSOR_CLICKS_KEY_PREFIX}sp-atomic`]);
    expect(mocks.settingUpsert).not.toHaveBeenCalled();
    expect(mocks.bumpMemoryCacheVersion).not.toHaveBeenCalled();
  });

  it("returns null without incrementing for inactive, missing, or unsafe sponsors", async () => {
    const inactive = makeSponsor({ id: "sp-off", active: false });
    const unsafe = makeSponsor({ id: "sp-bad", targetUrl: "javascript:alert(1)" });
    mocks.settingFindUnique.mockResolvedValue({ value: JSON.stringify([inactive, unsafe]) });

    expect(await recordSponsorClick("missing")).toBeNull();
    expect(await recordSponsorClick("sp-off")).toBeNull();
    expect(await recordSponsorClick("sp-bad")).toBeNull();
    expect(mocks.executeRaw).not.toHaveBeenCalled();
    expect(mocks.bumpMemoryCacheVersion).not.toHaveBeenCalled();
  });

  it("merges base sponsor.clicks and sponsor_impressions:<id> counters in listAdminSponsors", async () => {
    const s1 = makeSponsor({ id: "sp-1", clicks: 5 });
    const s2 = makeSponsor({ id: "sp-2", clicks: 2, tier: "silver" });
    mocks.settingFindUnique.mockResolvedValueOnce({ value: JSON.stringify([s1, s2]) });
    mocks.settingFindMany.mockResolvedValueOnce([
      { key: `${SPONSOR_CLICKS_KEY_PREFIX}sp-1`, value: "12" },
      { key: `${SPONSOR_IMPRESSIONS_KEY_PREFIX}sp-1`, value: "250" },
    ]);

    const list = await listAdminSponsors();

    expect(mocks.settingFindMany).toHaveBeenCalledWith({
      where: {
        key: {
          in: [
            `${SPONSOR_CLICKS_KEY_PREFIX}sp-1`,
            `${SPONSOR_CLICKS_KEY_PREFIX}sp-2`,
            `${SPONSOR_IMPRESSIONS_KEY_PREFIX}sp-1`,
            `${SPONSOR_IMPRESSIONS_KEY_PREFIX}sp-2`,
          ],
        },
      },
      select: { key: true, value: true },
    });
    expect(list.find((s) => s.id === "sp-1")?.clicks).toBe(17);
    expect(list.find((s) => s.id === "sp-1")?.impressions).toBe(250);
    expect(list.find((s) => s.id === "sp-2")?.clicks).toBe(2);
    expect(list.find((s) => s.id === "sp-2")?.impressions).toBe(0);
  });

  it("increments sponsor impressions atomically without wiping L1 cache", async () => {
    const active = makeSponsor({ id: "sp-view" });
    const inactive = makeSponsor({ id: "sp-paused", active: false });
    mocks.settingFindUnique.mockResolvedValue({ value: JSON.stringify([active, inactive]) });
    mocks.executeRaw.mockResolvedValueOnce(1);

    expect(await recordSponsorImpression("sp-view")).toBe(true);
    expect(mocks.executeRaw).toHaveBeenCalledTimes(1);
    const [, ...values] = mocks.executeRaw.mock.calls[0] as [TemplateStringsArray, ...unknown[]];
    expect(values).toEqual([`${SPONSOR_IMPRESSIONS_KEY_PREFIX}sp-view`]);
    expect(mocks.bumpMemoryCacheVersion).not.toHaveBeenCalled();

    expect(await recordSponsorImpression("sp-paused")).toBe(false);
    expect(await recordSponsorImpression("missing")).toBe(false);
    expect(mocks.executeRaw).toHaveBeenCalledTimes(1);
  });

  it("preserves base clicks on update and returns merged total", async () => {
    const s1 = makeSponsor({ id: "sp-1", clicks: 5 });
    mocks.settingFindUnique.mockResolvedValueOnce({ value: JSON.stringify([s1]) });
    mocks.settingUpsert.mockResolvedValueOnce({ key: SPONSORS_SETTING_KEY, value: "[]" });
    mocks.settingFindMany.mockResolvedValueOnce([
      { key: `${SPONSOR_CLICKS_KEY_PREFIX}sp-1`, value: "9" },
    ]);

    const updated = await updateAdminSponsor("sp-1", {
      nameFa: "حامی جدید",
      tier: "platinum",
      logoUrl: "/uploads/new.png",
      targetUrl: "https://example.com/new",
      placements: ["home_strip"],
      active: true,
      priority: 2,
    });

    expect(updated?.clicks).toBe(14);
    expect(mocks.bumpMemoryCacheVersion).toHaveBeenCalledTimes(1);
    const savedPayload = JSON.parse(mocks.settingUpsert.mock.calls[0][0].update.value) as SponsorRecord[];
    expect(savedPayload[0].clicks).toBe(5);
  });

  it("cleans up sponsor_clicks:<id> and sponsor_impressions:<id> when deleting a sponsor", async () => {
    const s1 = makeSponsor({ id: "sp-del" });
    mocks.settingFindUnique.mockResolvedValueOnce({ value: JSON.stringify([s1]) });
    mocks.settingUpsert.mockResolvedValueOnce({ key: SPONSORS_SETTING_KEY, value: "[]" });
    mocks.settingDeleteMany.mockResolvedValueOnce({ count: 2 });

    const deleted = await deleteAdminSponsor("sp-del");

    expect(deleted).toBe(true);
    expect(mocks.bumpMemoryCacheVersion).toHaveBeenCalledTimes(1);
    expect(mocks.settingDeleteMany).toHaveBeenCalledWith({
      where: {
        key: {
          in: [
            `${SPONSOR_CLICKS_KEY_PREFIX}sp-del`,
            `${SPONSOR_IMPRESSIONS_KEY_PREFIX}sp-del`,
          ],
        },
      },
    });
  });
});
