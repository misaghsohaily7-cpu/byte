import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  hash: vi.fn(async () => "bcrypt-hash"),
  rateLimit: vi.fn(() => true),
}));

vi.mock("@/lib/db", () => ({ db: { user: { findUnique: mocks.findUnique, create: mocks.create } } }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/repositories/referrals", () => ({ canReferToday: vi.fn(), findReferrerByCode: vi.fn() }));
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
