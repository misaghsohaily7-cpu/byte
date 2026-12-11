import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  hash: vi.fn(async () => "bcrypt-hash"),
  rateLimit: vi.fn(() => true),
  deleteMany: vi.fn(async () => ({ count: 1 })),
  emailTransport: vi.fn(() => "local-sink" as string | null),
  requestEmailVerification: vi.fn(async (): Promise<
    | { ok: true; localLink: string }
    | { ok: false; reason: string }
  > => ({ ok: true, localLink: "http://localhost:3000/verify-email?token=test" })),
}));

vi.mock("@/lib/db", () => ({ db: { user: { findUnique: mocks.findUnique, create: mocks.create, deleteMany: mocks.deleteMany } } }));
vi.mock("@/lib/rate-limit", () => ({
  rateLimit: mocks.rateLimit,
  rateLimitAsync: (...args: unknown[]) => Promise.resolve((mocks.rateLimit as (...a: unknown[]) => boolean)(...args)),
}));
vi.mock("@/lib/repositories/referrals", () => ({ canReferToday: vi.fn(), findReferrerByCode: vi.fn() }));
vi.mock("@/lib/repositories/email-verification", () => ({ requestEmailVerification: mocks.requestEmailVerification }));
vi.mock("@/lib/email/provider", () => ({ emailTransport: mocks.emailTransport }));
vi.mock("bcryptjs", () => ({ default: { hash: mocks.hash } }));

import { POST } from "./route";

const request = (body: unknown) => new Request("http://localhost/api/auth/register", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

describe("POST /api/auth/register authorization defaults", () => {
  beforeEach(() => {
    mocks.findUnique.mockReset().mockResolvedValue(null);
    mocks.create.mockReset().mockImplementation(async ({ data }) => ({
      id: "user-1",
      email: data.email,
      username: data.username,
      name: data.name,
      role: data.role,
    }));
    mocks.hash.mockReset().mockResolvedValue("bcrypt-hash");
    mocks.rateLimit.mockReset().mockReturnValue(true);
    mocks.deleteMany.mockReset().mockResolvedValue({ count: 1 });
    mocks.emailTransport.mockReset().mockReturnValue("local-sink");
    mocks.requestEmailVerification.mockReset().mockResolvedValue({ ok: true, localLink: "http://localhost:3000/verify-email?token=test" });
  });

  it("ignores requested privilege fields and always stores a regular user", async () => {
    const res = await POST(request({
      email: "  new@example.com ",
      username: "new_user",
      name: "New User",
      password: "password123",
      role: "admin",
      creatorEnabled: true,
    }));

    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ role: "user" });
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ email: "new@example.com", role: "user", passwordHash: "bcrypt-hash" }),
    }));
    const createData = mocks.create.mock.calls[0][0].data as Record<string, unknown>;
    expect(createData).not.toHaveProperty("creatorEnabled");
    expect(createData).not.toHaveProperty("role", "admin");
  });

  it("rejects malformed registration data before creating an account", async () => {
    const res = await POST(request({ email: "bad", username: "x", name: "N", password: "short" }));
    expect(res.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects oversized registration JSON before querying or writing users", async () => {
    const res = await POST(new Request("http://localhost/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "large@example.com", username: "large_user", name: "Large User", password: "password123", extra: "x".repeat(20 * 1024) }),
    }));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "too_large" });
    expect(mocks.findUnique).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("does not create accounts if no email transport is available", async () => {
    mocks.emailTransport.mockReturnValue(null);
    const res = await POST(request({ email: "new@example.com", username: "new_user", name: "New User", password: "password123" }));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "email_unavailable" });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("removes the new unverified account when delivery fails", async () => {
    mocks.requestEmailVerification.mockResolvedValueOnce({ ok: false, reason: "unavailable" });
    const res = await POST(request({ email: "new@example.com", username: "new_user", name: "New User", password: "password123" }));
    expect(res.status).toBe(503);
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { id: "user-1", emailVerifiedAt: null } });
  });

  it("rejects whitespace-only passwords before account creation", async () => {
    const res = await POST(request({
      email: "space@example.com",
      username: "space_user",
      name: "Space User",
      password: "        ",
    }));
    expect(res.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("does not privilege an account when the unique-email race is won elsewhere", async () => {
    mocks.create.mockRejectedValueOnce({ code: "P2002", meta: { target: ["email"] } });
    const res = await POST(request({
      email: "race@example.com",
      username: "race_user",
      name: "Race User",
      password: "password123",
      role: "admin",
    }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "email_taken" });
  });
});
