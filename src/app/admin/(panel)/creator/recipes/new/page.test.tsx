/**
 * page.test.tsx (I5) — the wizard entry page: influencer sees the wizard, a
 * non-influencer gets the 403. Viewer + registries are mocked.
 */
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }));

const h = vi.hoisted(() => ({
  viewer: { userId: "creator-1", role: "user", creatorEnabled: true } as { userId: string; role: string; creatorEnabled: boolean },
  reg: {
    verticals: [{ id: "bakery", nameFa: "نانوایی", nameEn: "Bakery" }],
    ingredients: [{ id: "flour", nameFa: "آرد", nameEn: "Flour", verticalIds: [] }],
  },
}));

vi.mock("@/lib/panel-viewer", () => ({ getPanelViewer: async () => h.viewer }));
vi.mock("@/lib/repositories/recipes", () => ({ getRegistries: async () => h.reg }));

import CreatorNewRecipePage from "./page";

const render = async () =>
  renderToString((await CreatorNewRecipePage()) as React.ReactElement).replace(/<!-- -->/g, "");

beforeEach(() => {
  h.viewer = { userId: "creator-1", role: "user", creatorEnabled: true };
});

describe("I5 — creator wizard page", () => {
  it("27. an influencer can access the wizard", async () => {
    const html = await render();
    expect(html).toContain("Add a recipe");
    expect(html).toContain("Step 1 of 4");
    expect(html).toContain("Click to add a photo"); // step 1 body
  });

  it("28. a non-influencer is blocked with a 403", async () => {
    h.viewer = { userId: "editor-1", role: "editor", creatorEnabled: false };
    const html = await render();
    expect(html).toContain("403");
    expect(html).not.toContain("Step 1 of 4");
  });
});
