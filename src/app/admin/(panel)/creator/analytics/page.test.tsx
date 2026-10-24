/**
 * page.test.tsx (I4) — the creator analytics page: influencer renders the
 * report; a non-influencer gets the 403. Data + viewer are mocked.
 */
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  viewer: { userId: "creator-1", role: "user", creatorEnabled: true } as { userId: string; role: string; creatorEnabled: boolean },
  profile: { activityTier: "bronze" } as { activityTier: string },
  days: 0,
  stats: {
    totalViews: 0,
    uniqueVisitors: 0,
    viewsByDay: [] as { date: string; views: number; unique: number }[],
    topRecipes: [] as { recipeId: string; title: string; views: number }[],
    topReferrers: [] as { domain: string; count: number }[],
  },
}));

vi.mock("@/lib/panel-viewer", () => ({ getPanelViewer: async () => h.viewer }));
vi.mock("@/lib/repositories/users", () => ({
  getUserProfile: async () => h.profile,
}));
vi.mock("@/lib/repositories/analytics", () => ({
  getCreatorAnalytics: async (_id: string, days: number) => {
    h.days = days;
    return h.stats;
  },
}));

import CreatorAnalyticsPage from "./page";

const render = async (sp: Record<string, string> = {}) => {
  const el = await CreatorAnalyticsPage({ searchParams: Promise.resolve(sp) });
  return renderToString(el as React.ReactElement).replace(/<!-- -->/g, "");
};

beforeEach(() => {
  h.viewer = { userId: "creator-1", role: "user", creatorEnabled: true };
  h.profile = { activityTier: "gold" };
  h.days = 0;
  h.stats = {
    totalViews: 12458,
    uniqueVisitors: 8234,
    viewsByDay: Array.from({ length: 30 }, (_, i) => ({ date: `2026-03-${String(i + 1).padStart(2, "0")}`, views: i, unique: i })),
    topRecipes: [
      { recipeId: "r1", title: "کباب کوبیده", views: 2341 },
      { recipeId: "r2", title: "نان بربری", views: 1892 },
    ],
    topReferrers: [
      { domain: "instagram.com", count: 6234 },
      { domain: "google.com", count: 2145 },
      { domain: "direct", count: 1879 },
    ],
  };
});

describe("I4 — creator analytics page", () => {
  it("18/20/21/22/23. an influencer sees formatted stats, chart, top recipes + referrers", async () => {
    const html = await render();
    expect(html).toContain("Analytics");
    expect(html).toContain("12,458"); // formatted total views
    expect(html).toContain("8,234"); // formatted unique
    expect(html).toContain("<svg"); // chart
    expect(html).toContain("Top recipes");
    expect(html).toContain("کباب کوبیده");
    expect(html).toContain("2,341"); // recipe count
    expect(html).toContain("Top referrers");
    expect(html).toContain("instagram.com");
    expect(html).toContain("6,234");
  });

  it("19. a non-influencer is blocked with a 403", async () => {
    h.viewer = { userId: "editor-1", role: "editor", creatorEnabled: false };
    const html = await render();
    expect(html).toContain("403");
    expect(html).not.toContain("Top recipes");
  });

  it("renders the empty state safely with no data", async () => {
    h.stats = { totalViews: 0, uniqueVisitors: 0, viewsByDay: [], topRecipes: [], topReferrers: [] };
    const html = await render();
    expect(html).toContain("No views yet.");
    expect(html).toContain("No referrers yet.");
  });

  it("19. Silver+ sees the extended 90-day window by default", async () => {
    h.profile = { activityTier: "silver" };
    await render();
    expect(h.days).toBe(90);
  });

  it("20. Bronze sees the standard 30-day window by default", async () => {
    h.profile = { activityTier: "bronze" };
    await render();
    expect(h.days).toBe(30);
  });

  it("21. Gold+ sees the advanced referrers breakdown; Bronze is locked", async () => {
    h.profile = { activityTier: "gold" };
    expect(await render()).toContain("advanced");
    h.profile = { activityTier: "bronze" };
    const locked = await render();
    expect(locked).toContain("unlocks at");
    expect(locked).not.toContain("Top referrers · advanced");
  });
});
