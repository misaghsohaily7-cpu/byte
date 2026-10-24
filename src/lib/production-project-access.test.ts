import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ requireLiveMe: vi.fn(), resolveViewer: vi.fn() }));

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: h.requireLiveMe }));
vi.mock("@/lib/membership", () => ({ resolveViewer: h.resolveViewer }));

import { requireProductionProjectAccess } from "./production-project-access";

describe("production project tier access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.requireLiveMe.mockResolvedValue({ ok: true, userId: "owner-1" });
    h.resolveViewer.mockResolvedValue({ userId: "owner-1", accessLevel: "club" });
  });

  it("allows an expired member to read saved projects as read-only", async () => {
    await expect(requireProductionProjectAccess()).resolves.toMatchObject({ ok: true, userId: "owner-1", canEdit: false });
  });

  it("blocks edits and exports unless access is Pro", async () => {
    const result = await requireProductionProjectAccess(true);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.res.status).toBe(403);
  });

  it("allows a current Pro member to edit", async () => {
    h.resolveViewer.mockResolvedValue({ userId: "owner-1", accessLevel: "pro" });
    await expect(requireProductionProjectAccess(true)).resolves.toMatchObject({ ok: true, canEdit: true });
  });
});
