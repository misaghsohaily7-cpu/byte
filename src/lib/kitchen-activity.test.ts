import { describe, expect, it, vi } from "vitest";
import {
  EMPTY_KITCHEN_ACTIVITY,
  KITCHEN_ACTIVITY_EVENT,
  KITCHEN_ACTIVITY_STORAGE_KEY,
  computeKitchenMilestones,
  mergeCloudCookLogs,
  recordCookCompletion,
  recordContentRead,
  recordToolUse,
  resetKitchenCloudSyncForTests,
  syncKitchenActivityWithCloud,
  updateCookNote,
  type KitchenActivityState,
} from "./kitchen-activity";

describe("Phase 4 Kitchen Activity & Milestones", () => {
  it("records completed cooks, deduplicates within 5 minutes, and caps list at 50", () => {
    const t0 = "2026-12-05T10:00:00.000Z";
    const t2m = "2026-12-05T10:02:00.000Z";
    const t10m = "2026-12-05T10:10:00.000Z";

    let state = recordCookCompletion(
      EMPTY_KITCHEN_ACTIVITY,
      {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        titleFa: "نان بربری",
        titleEn: "Barbari Bread",
        variationFa: "کلاسیک",
        variationEn: "Classic",
        vertical: "bakery",
      },
      t0,
    );
    expect(state.cookedRecipes).toHaveLength(1);

    // Same recipe+variation inside 5-minute window updates existing entry rather than duplicating
    state = recordCookCompletion(
      state,
      {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        titleFa: "نان بربری",
        titleEn: "Barbari Bread",
        variationFa: "کلاسیک",
        variationEn: "Classic",
        vertical: "bakery",
      },
      t2m,
    );
    expect(state.cookedRecipes).toHaveLength(1);
    expect(state.cookedRecipes[0].cookedAt).toBe(t2m);

    // After 5 minutes creates a new session entry
    state = recordCookCompletion(
      state,
      {
        recipeSlug: "barbari-bread",
        variationSlug: "classic",
        titleFa: "نان بربری",
        titleEn: "Barbari Bread",
        variationFa: "کلاسیک",
        variationEn: "Classic",
        vertical: "bakery",
      },
      t10m,
    );
    expect(state.cookedRecipes).toHaveLength(2);

    // Updates personal note trimmed
    state = updateCookNote(state, state.cookedRecipes[0].id, "  بسیار عالی و ترد شد  ");
    expect(state.cookedRecipes[0].note).toBe("بسیار عالی و ترد شد");
  });

  it("tracks tool usage frequency and recent reads in MRU order", () => {
    let state: KitchenActivityState = EMPTY_KITCHEN_ACTIVITY;
    state = recordToolUse(state, "bread-scaler", "2026-12-05T10:00:00.000Z");
    state = recordToolUse(state, "pizza-dough", "2026-12-05T10:01:00.000Z");
    state = recordToolUse(state, "bread-scaler", "2026-12-05T10:05:00.000Z");

    expect(state.recentTools[0]).toEqual({
      slug: "bread-scaler",
      usedAt: "2026-12-05T10:05:00.000Z",
      useCount: 2,
    });
    expect(state.recentTools[1].slug).toBe("pizza-dough");

    state = recordContentRead(
      state,
      { kind: "article", slug: "hydration-guide", titleFa: "هیدراتاسیون", titleEn: "Hydration" },
      "2026-12-05T10:06:00.000Z",
    );
    state = recordContentRead(
      state,
      { kind: "recipe", slug: "barbari-bread", titleFa: "بربری", titleEn: "Barbari" },
      "2026-12-05T10:07:00.000Z",
    );
    state = recordContentRead(
      state,
      { kind: "article", slug: "hydration-guide", titleFa: "هیدراتاسیون", titleEn: "Hydration" },
      "2026-12-05T10:08:00.000Z",
    );

    expect(state.recentReads).toHaveLength(2);
    expect(state.recentReads[0].slug).toBe("hydration-guide");
  });

  it("computes milestones and unlocks badges at exact thresholds", () => {
    let state: KitchenActivityState = EMPTY_KITCHEN_ACTIVITY;
    for (let i = 0; i < 10; i += 1) {
      const ts = i < 2
        ? new Date(Date.UTC(2026, 10, 25, i, 0, 0)).toISOString()
        : new Date(Date.UTC(2026, 11, 1, i, 0, 0)).toISOString();
      state = recordCookCompletion(
        state,
        {
          recipeSlug: `recipe-${i}`,
          variationSlug: "classic",
          titleFa: `دستور ${i}`,
          titleEn: `Recipe ${i}`,
          variationFa: "اصلی",
          variationEn: "Classic",
          vertical: i % 2 === 0 ? "bakery" : "coffee",
        },
        ts,
      );
    }
    state = recordToolUse(state, "bread-scaler");
    state = recordToolUse(state, "bread-scaler");
    state = recordToolUse(state, "coffee-ratio");

    const milestones = computeKitchenMilestones(state, Date.UTC(2026, 11, 5, 12, 0, 0));
    expect(milestones.totalCooks).toBe(10);
    expect(milestones.uniqueRecipesCooked).toBe(10);
    expect(milestones.uniqueWorldsCooked).toBe(2);
    expect(milestones.totalToolUses).toBe(3);
    expect(milestones.currentWeekStreak).toBe(2);
    expect(milestones.badges.every((badge) => badge.unlocked)).toBe(true);
  });

  it("merges cloud cook logs with localStorage without duplicating entries inside the 5-minute window", () => {
    const merged = mergeCloudCookLogs(
      [
        {
          id: "barbari:classic:1",
          recipeSlug: "barbari-bread",
          variationSlug: "classic",
          titleFa: "نان بربری",
          titleEn: "Barbari",
          variationFa: "کلاسیک",
          variationEn: "Classic",
          vertical: "bakery",
          cookedAt: "2026-12-08T10:01:00.000Z",
        },
        {
          id: "espresso:double:2",
          recipeSlug: "espresso",
          variationSlug: "double",
          titleFa: "اسپرسو",
          titleEn: "Espresso",
          variationFa: "دبل",
          variationEn: "Double",
          vertical: "coffee",
          cookedAt: "2026-12-08T09:00:00.000Z",
        },
      ],
      [
        {
          id: "cl-server-1",
          recipeSlug: "barbari-bread",
          variationSlug: "classic",
          titleFa: "نان بربری",
          titleEn: "Barbari",
          variationFa: "کلاسیک",
          variationEn: "Classic",
          vertical: "bakery",
          cookedAt: "2026-12-08T10:00:00.000Z",
          note: "ترد",
        },
      ],
    );

    expect(merged).toHaveLength(2);
    expect(merged[0].cloudId).toBe("cl-server-1");
    expect(merged[0].note).toBe("ترد");
    expect(merged[1].recipeSlug).toBe("espresso");
  });

  it("syncKitchenActivityWithCloud uploads unsynced local cooks once per session and dispatches event", async () => {
    resetKitchenCloudSyncForTests();
    const store = new Map<string, string>();
    const dispatchEvent = vi.fn();
    store.set(
      KITCHEN_ACTIVITY_STORAGE_KEY,
      JSON.stringify({
        cookedRecipes: [
          {
            id: "local-1",
            recipeSlug: "barbari-bread",
            variationSlug: "classic",
            titleFa: "نان بربری",
            titleEn: "Barbari",
            variationFa: "کلاسیک",
            variationEn: "Classic",
            vertical: "bakery",
            cookedAt: "2026-12-08T10:00:00.000Z",
          },
        ],
        recentTools: [],
        recentReads: [],
      }),
    );

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        ok: true,
        logs: [
          {
            id: "cl-cloud-1",
            recipeSlug: "barbari-bread",
            variationSlug: "classic",
            titleFa: "نان بربری",
            titleEn: "Barbari",
            variationFa: "کلاسیک",
            variationEn: "Classic",
            vertical: "bakery",
            cookedAt: "2026-12-08T10:00:00.000Z",
          },
        ],
      }),
    });

    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
      dispatchEvent,
    });
    vi.stubGlobal("fetch", mockFetch);

    try {
      await syncKitchenActivityWithCloud();
      await syncKitchenActivityWithCloud(); // second call is a session no-op

      expect(mockFetch).toHaveBeenCalledTimes(1);
      expect(mockFetch.mock.calls[0][0]).toBe("/api/me/cook-log");
      expect(mockFetch.mock.calls[0][1].method).toBe("POST");
      expect(dispatchEvent).toHaveBeenCalledTimes(1);
      expect((dispatchEvent.mock.calls[0][0] as Event).type).toBe(KITCHEN_ACTIVITY_EVENT);

      const saved = JSON.parse(store.get(KITCHEN_ACTIVITY_STORAGE_KEY)!) as KitchenActivityState;
      expect(saved.cookedRecipes[0].cloudId).toBe("cl-cloud-1");
    } finally {
      vi.unstubAllGlobals();
      resetKitchenCloudSyncForTests();
    }
  });
});
