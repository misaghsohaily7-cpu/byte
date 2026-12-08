import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  gate: { ok: true as boolean, userId: "user-1", res: new Response(null, { status: 401 }) },
  changeUserPassword: vi.fn(),
  rateLimit: vi.fn(() => true),
}));

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: async () => harness.gate }));
vi.mock("@/lib/repositories/users", () => ({ changeUserPassword: harness.changeUserPassword }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: harness.rateLimit,
  rateLimitAsync: (...args: unknown[]) =>
    Promise.resolve((harness.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));

import { POST } from "./route";

describe("POST /api/auth/change-password", () => {
  beforeEach(() => {
    harness.gate = { ok: true, userId: "user-1", res: new Response(null, { status: 401 }) };
    harness.changeUserPassword.mockReset().mockResolvedValue({ ok: true });
    harness.rateLimit.mockReset().mockReturnValue(true);
  });

  it("rejects a stale or disabled session before checking the password", async () => {
    harness.gate = {
      ok: false,
      userId: "",
      res: Response.json({ error: "session_expired" }, { status: 401 }),
    };

    const response = await POST(new Request("http://byte.test/api/auth/change-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: "old-password", newPassword: "new-password" }),
    }));

    expect(response.status).toBe(401);
    expect(harness.changeUserPassword).not.toHaveBeenCalled();
  });

  it("changes the password only for the live session identity", async () => {
    const response = await POST(new Request("http://byte.test/api/auth/change-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: "old-password", newPassword: "  new-password  " }),
    }));

    expect(response.status).toBe(200);
    expect(harness.changeUserPassword).toHaveBeenCalledWith(
      "user-1",
      "old-password",
      "  new-password  ",
    );
  });

  it("rejects whitespace-only new passwords", async () => {
    const response = await POST(new Request("http://byte.test/api/auth/change-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword: "old-password", newPassword: "        " }),
    }));

    expect(response.status).toBe(400);
    expect(harness.changeUserPassword).not.toHaveBeenCalled();
  });
});
