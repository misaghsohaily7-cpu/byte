import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  cookLogFindMany: vi.fn(),
  cookLogFindFirst: vi.fn(),
  cookLogCreate: vi.fn(),
  cookLogCreateMany: vi.fn(),
  cookLogUpdate: vi.fn(),
  cookLogGroupBy: vi.fn(),
  userFindFirst: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    cookLog: {
      findMany: harness.cookLogFindMany,
      findFirst: harness.cookLogFindFirst,
      create: harness.cookLogCreate,
      createMany: harness.cookLogCreateMany,
      update: harness.cookLogUpdate,
      groupBy: harness.cookLogGroupBy,
    },
    user: {
      findFirst: harness.userFindFirst,
    },
  },
}));

import {
  getRecipeCookCount,
  getUserCookLogSummary,
  getUserCookLogSummaryByUsername,
  isSafeMediaUrl,
  listUserCookLogs,
  recordUserCookLog,
  syncUserCookLogs,
  updateUserCookLog,
} from "./cook-log";

function sampleRow(over: Partial<{
  id: string;
  recipeSlug: string;
  variationSlug: string;
  titleFa: string;
  titleEn: string;
  variationFa: string;
  variationEn: string;
  vertical: string;
  note: string | null;
  photoUrl: string | null;
  cookedAt: Date;
  createdAt: Date;
}> = {}) {
  return {
    id: "cl-1",
    recipeSlug: "barbari-bread",
    variationSlug: "classic",
    titleFa: "نان بربری",
    titleEn: "Barbari Bread",
    variationFa: "کلاسیک",
    variationEn: "Classic",
    vertical: "bakery",
    note: null,
    photoUrl: null,
    cookedAt: new Date("2026-12-08T10:00:00.000Z"),
    createdAt: new Date("2026-12-08T10:00:00.000Z"),
    ...over,
  };
}

describe("cook-log repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates media URLs safely (blocks XSS, data:, http:, localhost, private IPs, traversal)", () => {
    expect(isSafeMediaUrl("https://cdn.byte.food/photos/bread.webp")).toBe(true);
    expect(isSafeMediaUrl("/uploads/cooks/bread.jpg")).toBe(true);
    expect(isSafeMediaUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeMediaUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeMediaUrl("http://cdn.byte.food/bread.jpg")).toBe(false);
    expect(isSafeMediaUrl("https://localhost/a.jpg")).toBe(false);
    expect(isSafeMediaUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeMediaUrl("https://192.168.1.10/img.png")).toBe(false);
    expect(isSafeMediaUrl("//evil.example/a.jpg")).toBe(false);
    expect(isSafeMediaUrl("/uploads/../etc/passwd")).toBe(false);
  });

  it("lists user cook logs ordered newest first and clamps limit", async () => {
    harness.cookLogFindMany.mockResolvedValue([sampleRow()]);
    const logs = await listUserCookLogs("user-1", 500);
    expect(logs).toHaveLength(1);
    expect(logs[0].cookedAt).toBe("2026-12-08T10:00:00.000Z");
    expect(harness.cookLogFindMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      orderBy: { cookedAt: "desc" },
      take: 100,
    });
  });

  it("creates a new CookLog and deduplicates rapid clicks within 5 minutes", async () => {
    harness.cookLogFindFirst.mockResolvedValueOnce(null);
    harness.cookLogCreate.mockResolvedValueOnce(sampleRow());

    const created = await recordUserCookLog("user-1", {
      recipeSlug: "barbari-bread",
      variationSlug: "classic",
      titleFa: "نان بربری",
      titleEn: "Barbari Bread",
      variationFa: "کلاسیک",
      variationEn: "Classic",
      vertical: "bakery",
      cookedAt: "2026-12-08T10:00:00.000Z",
    });
    expect(created.id).toBe("cl-1");
    expect(harness.cookLogCreate).toHaveBeenCalledTimes(1);

    // Within 5 minutes -> updates existing row instead of creating duplicate
    harness.cookLogFindFirst.mockResolvedValueOnce(sampleRow());
    harness.cookLogUpdate.mockResolvedValueOnce(
      sampleRow({
        cookedAt: new Date("2026-12-08T10:02:00.000Z"),
        note: "بسیار ترد شد",
      }),
    );

    const updated = await recordUserCookLog("user-1", {
      recipeSlug: "barbari-bread",
      variationSlug: "classic",
      titleFa: "نان بربری",
      note: "  بسیار ترد شد  ",
      cookedAt: "2026-12-08T10:02:00.000Z",
    });
    expect(updated.note).toBe("بسیار ترد شد");
    expect(harness.cookLogUpdate).toHaveBeenCalledTimes(1);
  });

  it("rejects unsafe photoUrl on create and update", async () => {
    await expect(
      recordUserCookLog("user-1", {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        titleFa: "نان بربری",
        photoUrl: "javascript:alert(1)",
      }),
    ).rejects.toThrow();

    await expect(
      updateUserCookLog("user-1", "cl-1", {
        photoUrl: "https://127.0.0.1/secret.png",
      }),
    ).rejects.toThrow();
  });

  it("enforces ownership on updateUserCookLog", async () => {
    harness.cookLogFindFirst.mockResolvedValueOnce(null);
    expect(await updateUserCookLog("user-2", "cl-1", { note: "hi" })).toBeNull();
    expect(harness.cookLogUpdate).not.toHaveBeenCalled();

    harness.cookLogFindFirst.mockResolvedValueOnce({ id: "cl-1" });
    harness.cookLogUpdate.mockResolvedValueOnce(
      sampleRow({ note: "عالی", photoUrl: "https://cdn.byte.food/ok.jpg" }),
    );
    const updated = await updateUserCookLog("user-1", "cl-1", {
      note: "عالی",
      photoUrl: "https://cdn.byte.food/ok.jpg",
    });
    expect(updated?.photoUrl).toBe("https://cdn.byte.food/ok.jpg");
  });

  it("performs idempotent bulk sync skipping items within 5 minutes of existing logs", async () => {
    harness.cookLogFindMany
      .mockResolvedValueOnce([
        {
          recipeSlug: "barbari-bread",
          variationSlug: "classic",
          cookedAt: new Date("2026-12-08T10:00:00.000Z"),
        },
      ])
      .mockResolvedValueOnce([
        sampleRow({ id: "cl-2", recipeSlug: "espresso", cookedAt: new Date("2026-12-08T11:00:00.000Z") }),
        sampleRow({ id: "cl-1" }),
      ]);
    harness.cookLogCreateMany.mockResolvedValue({ count: 1 });

    const logs = await syncUserCookLogs("user-1", [
      {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        titleFa: "نان بربری",
        cookedAt: "2026-12-08T10:02:00.000Z", // duplicate within 5m
      },
      {
        recipeSlug: "espresso",
        variationSlug: "double",
        titleFa: "اسپرسو",
        vertical: "coffee",
        cookedAt: "2026-12-08T11:00:00.000Z",
      },
    ]);

    expect(harness.cookLogCreateMany).toHaveBeenCalledTimes(1);
    const inserted = harness.cookLogCreateMany.mock.calls[0][0].data;
    expect(inserted).toHaveLength(1);
    expect(inserted[0].recipeSlug).toBe("espresso");
    expect(logs).toHaveLength(2);
  });

  it("counts distinct users who cooked a recipe", async () => {
    harness.cookLogGroupBy.mockResolvedValue([{ userId: "u1" }, { userId: "u2" }, { userId: "u3" }]);
    expect(await getRecipeCookCount("barbari-bread")).toBe(3);
    expect(harness.cookLogGroupBy).toHaveBeenCalledWith({
      by: ["userId"],
      where: { recipeSlug: "barbari-bread" },
    });
  });

  it("computes public member milestones & badges and resolves by username safely", async () => {
    harness.userFindFirst.mockResolvedValueOnce({ id: "user-1" });
    harness.cookLogFindMany.mockResolvedValueOnce([
      sampleRow({ id: "cl-1", recipeSlug: "barbari", vertical: "bakery" }),
      sampleRow({ id: "cl-2", recipeSlug: "espresso", vertical: "coffee" }),
    ]);

    const summary = await getUserCookLogSummaryByUsername("byte_chef");
    expect(summary).not.toBeNull();
    expect(summary?.totalCooks).toBe(2);
    expect(summary?.uniqueWorldsCooked).toBe(2);
    expect(summary?.badges.find((b) => b.id === "first_cook")?.unlocked).toBe(true);
    expect(summary?.badges.find((b) => b.id === "multi_world")?.unlocked).toBe(true);
    expect(summary?.recentCooks).toHaveLength(2);

    harness.userFindFirst.mockResolvedValueOnce(null);
    expect(await getUserCookLogSummaryByUsername("missing")).toBeNull();

    harness.cookLogFindMany.mockResolvedValueOnce([]);
    const empty = await getUserCookLogSummary("empty-user");
    expect(empty.totalCooks).toBe(0);
    expect(empty.recentCooks).toEqual([]);
    expect(empty.badges.every((b) => !b.unlocked)).toBe(true);
  });
});
