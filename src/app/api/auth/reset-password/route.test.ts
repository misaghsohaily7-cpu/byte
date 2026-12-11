import { beforeEach, describe, expect, it, vi } from "vitest";

const harness = vi.hoisted(() => ({
  resetPassword: vi.fn(),
  rateLimit: vi.fn(() => true),
}));

vi.mock("@/lib/repositories/users", () => ({ resetPassword: harness.resetPassword }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: harness.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((harness.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));

import { POST } from "./route";

const request = (password: string) => new Request("http://byte.test/api/auth/reset-password", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ token: "valid-test-reset-token-long-enough", password }),
});

describe("POST /api/auth/reset-password password policy", () => {
  beforeEach(() => {
    harness.resetPassword.mockReset().mockResolvedValue({ ok: true });
    harness.rateLimit.mockReset().mockReturnValue(true);
  });

  it("rejects whitespace-only passwords", async () => {
    const response = await POST(request("        "));
    expect(response.status).toBe(400);
    expect(harness.resetPassword).not.toHaveBeenCalled();
  });

  it("preserves spaces exactly so reset and sign-in use the same password", async () => {
    const password = "  new-password  ";
    const response = await POST(request(password));
    expect(response.status).toBe(200);
    expect(harness.resetPassword).toHaveBeenCalledWith("valid-test-reset-token-long-enough", password);
  });

  it("rejects an oversized request before attempting to consume a reset token", async () => {
    const response = await POST(new Request("http://byte.test/api/auth/reset-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: "x".repeat(9 * 1024), password: "new-strong-password-123" }),
    }));
    expect(response.status).toBe(413);
    expect(harness.resetPassword).not.toHaveBeenCalled();
  });
});
