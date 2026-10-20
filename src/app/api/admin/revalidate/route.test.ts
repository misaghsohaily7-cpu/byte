import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  panel: { ok: false as boolean },
  requirePanel: vi.fn(),
  revalidateContent: vi.fn(() => ["/"]),
}));

vi.mock("@/lib/admin-guard", () => ({
  requirePanel: harness.requirePanel,
}));

vi.mock("@/lib/revalidate-content", () => ({
  revalidateContent: harness.revalidateContent,
}));

import { POST } from "./route";

describe("POST /api/admin/revalidate", () => {
  const previousSecret = process.env.REVALIDATE_SECRET;

  beforeEach(() => {
    harness.requirePanel.mockReset();
    harness.revalidateContent.mockClear();
    harness.requirePanel.mockResolvedValue({ ok: harness.panel.ok });
    delete process.env.REVALIDATE_SECRET;
  });

  afterEach(() => {
    if (previousSecret === undefined) delete process.env.REVALIDATE_SECRET;
    else process.env.REVALIDATE_SECRET = previousSecret;
  });

  it("rejects a non-panel session and does not revalidate", async () => {
    const response = await POST(new Request("http://localhost/api/admin/revalidate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "recipe" }),
    }));

    expect(response.status).toBe(401);
    expect(harness.requirePanel).toHaveBeenCalledOnce();
    expect(harness.revalidateContent).not.toHaveBeenCalled();
  });

  it("allows a panel session", async () => {
    harness.requirePanel.mockResolvedValue({ ok: true, userId: "editor-1" });
    const response = await POST(new Request("http://localhost/api/admin/revalidate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "article", tags: ["bread"] }),
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ revalidated: true, triggeredBy: "staff-session" });
    expect(harness.revalidateContent).toHaveBeenCalledWith({ tags: ["bread"] });
  });

  it("allows the configured secret without requiring a database-backed session", async () => {
    process.env.REVALIDATE_SECRET = "test-secret-value";
    const response = await POST(new Request("http://localhost/api/admin/revalidate", {
      method: "POST",
      headers: { "x-revalidate-secret": "test-secret-value" },
    }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ revalidated: true, triggeredBy: "secret" });
    expect(harness.requirePanel).not.toHaveBeenCalled();
  });
});
