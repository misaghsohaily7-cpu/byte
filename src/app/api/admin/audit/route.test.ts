import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  listAdminAuditEvents: vi.fn(),
}));

vi.mock("@/lib/admin-guard", () => ({ requireAdmin: harness.requireAdmin }));
vi.mock("@/lib/repositories/admin-audit", () => ({ listAdminAuditEvents: harness.listAdminAuditEvents }));

import { GET } from "./route";

describe("GET /api/admin/audit", () => {
  beforeEach(() => {
    harness.requireAdmin.mockReset();
    harness.listAdminAuditEvents.mockReset();
  });

  it("blocks non-admin access before reading audit history", async () => {
    harness.requireAdmin.mockResolvedValue({ ok: false, res: Response.json({ error: "forbidden" }, { status: 403 }) });
    const response = await GET(new Request("http://localhost/api/admin/audit"));
    expect(response.status).toBe(403);
    expect(harness.listAdminAuditEvents).not.toHaveBeenCalled();
  });

  it("bounds the result count and returns only repository-allowlisted events", async () => {
    harness.requireAdmin.mockResolvedValue({ ok: true, userId: "admin-fixture" });
    harness.listAdminAuditEvents.mockResolvedValue([{ id: "event-1", action: "content_deleted", entityType: "recipe", entityId: "recipe-1", actorEmail: "admin@byte.test", before: { slug: "test" }, after: { deleted: true }, createdAt: "2026-10-29T00:00:00.000Z" }]);
    const response = await GET(new Request("http://localhost/api/admin/audit?limit=17"));
    expect(response.status).toBe(200);
    expect(harness.listAdminAuditEvents).toHaveBeenCalledWith(17);
    expect(await response.json()).toMatchObject({ events: [{ action: "content_deleted", entityType: "recipe" }] });
  });

  it("rejects malformed and out-of-range limits", async () => {
    harness.requireAdmin.mockResolvedValue({ ok: true, userId: "admin-fixture" });
    for (const limit of ["0", "101", "nope"]) {
      const response = await GET(new Request(`http://localhost/api/admin/audit?limit=${limit}`));
      expect(response.status).toBe(400);
    }
    expect(harness.listAdminAuditEvents).not.toHaveBeenCalled();
  });
});
