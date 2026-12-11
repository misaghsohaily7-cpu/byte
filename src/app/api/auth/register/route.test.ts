/**
 * route.test.ts (I7) — signup referral attachment against the live DB. The
 * IP rate limit is mocked so the test doesn't trip the signup throttle.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rate-limit", () => ({ rateLimit: () => true, rateLimitAsync: async () => true }));

import { db } from "@/lib/db";
import { getOrCreateInviteCode } from "@/lib/repositories/referrals";
import { POST } from "./route";

const P = "rail-i7b-";

const req = (body: unknown) =>
  new Request("http://localhost/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

let code = "";
let unverifiedCode = "";

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: P } } });
  const ref = await db.user.create({
    data: { email: `${P}ref@test.byte`, role: "user", creatorEnabled: true, isVerified: true, instagramHandle: "rail_i7_reg_ref" },
    select: { id: true },
  });
  code = (await getOrCreateInviteCode(ref.id))!;
  const unverified = await db.user.create({
    data: {
      email: `${P}unver@test.byte`,
      role: "user", creatorEnabled: true,
      isVerified: false,
      instagramHandle: "rail_i7_reg_unver",
      inviteCode: "AAAA2222", // a code on an UNVERIFIED account
    },
    select: { id: true },
  });
  void unverified;
  unverifiedCode = "AAAA2222";
});

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: P } } });
});

describe("I7 — signup attaches the referrer", () => {
  it("always creates a regular user even if a public request supplies a privileged role", async () => {
    const res = await POST(req({
      email: `${P}role@test.byte`,
      username: "rail_i7_role",
      name: "Regular User",
      password: "password123",
      role: "admin",
      creatorEnabled: true,
    }));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.role).toBe("user");
    const stored = await db.user.findUnique({ where: { email: `${P}role@test.byte` }, select: { role: true, creatorEnabled: true } });
    expect(stored).toEqual({ role: "user", creatorEnabled: false });
  });

  it("8. a valid ref sets referredBy + referredAt", async () => {
    const res = await POST(req({ email: `${P}new1@test.byte`, username: "rail_i7_new1", name: "New One", password: "password123", ref: code }));
    expect(res.status).toBe(201);
    const u = await db.user.findUnique({ where: { email: `${P}new1@test.byte` }, select: { referredBy: true, referredAt: true } });
    expect(u?.referredBy).toBeTruthy();
    expect(u?.referredAt).toBeTruthy();
  });

  it("9. an unknown ref does NOT set referredBy", async () => {
    const res = await POST(req({ email: `${P}new2@test.byte`, username: "rail_i7_new2", name: "New Two", password: "password123", ref: "ZZZZZZZZ" }));
    expect(res.status).toBe(201);
    const u = await db.user.findUnique({ where: { email: `${P}new2@test.byte` }, select: { referredBy: true } });
    expect(u?.referredBy).toBeNull();
  });

  it("10. a code on an UNVERIFIED account does NOT set referredBy", async () => {
    const res = await POST(req({ email: `${P}new3@test.byte`, username: "rail_i7_new3", name: "New Three", password: "password123", ref: unverifiedCode }));
    expect(res.status).toBe(201);
    expect((await db.user.findUnique({ where: { email: `${P}new3@test.byte` }, select: { referredBy: true } }))?.referredBy).toBeNull();
  });

  it("11. an existing email is rejected (no double referral)", async () => {
    const res = await POST(req({ email: `${P}new1@test.byte`, username: "rail_i7_dup", name: "Dup", password: "password123", ref: code }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "email_taken" });
  });
});
