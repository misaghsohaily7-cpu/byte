/**
 * influencer.test.ts (I1) — live-DB repository + profile-API integration for
 * the influencer surface. Fixtures are namespaced rail-i1-* and removed in
 * afterAll. The Next runtime seams (admin guard + cache revalidation) are
 * mocked; everything under them runs for real against local Postgres.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";

vi.mock("@/lib/admin-guard", () => ({
  requireAdmin: async () => ({ ok: true, userId: "rail-i1-admin" }),
  requirePanel: async () => ({ ok: true, userId: "rail-i1-admin" }),
}));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: () => [] }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import {
  ASSIGNABLE_ROLES,
  findUserByInstagramHandle,
  isAssignableRole,
  isInfluencerRole,
  isInstagramHandleTaken,
  updateInfluencerProfile,
} from "./users";
import { db } from "@/lib/db";
import { PUT as PUT_Profile } from "@/app/api/admin/users/[id]/profile/route";

const PASSWORD = "RailI1Pass123!";
const ACTOR_EMAIL = "rail-i1-actor@test.byte";
const PLAIN_EMAIL = "rail-i1-plain@test.byte";
const HANDLE = "rail_i1_creator";

let actorId = "";
let plainId = "";

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: "rail-i1-" } } });
  const hash = await bcrypt.hash(PASSWORD, 10);
  const actor = await db.user.create({
    data: {
      email: ACTOR_EMAIL,
      name: "Rail I1 Creator",
      role: "influencer",
      passwordHash: hash,
      instagramHandle: HANDLE,
      instagramFollowers: 12345,
      bioFa: "سرآشپز آزمایشی",
      bioEn: "Rail I1 test creator",
      avatar: "/logo.svg",
      specialty: "cooking",
      isVerified: true,
    },
    select: { id: true },
  });
  actorId = actor.id;
  const plain = await db.user.create({
    data: {
      email: PLAIN_EMAIL,
      name: "Rail I1 Plain",
      role: "user",
      instagramHandle: "rail_i1_plain",
    },
    select: { id: true },
  });
  plainId = plain.id;
});

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { startsWith: "rail-i1-" } } });
});

const paramsOf = (id: string) => ({ params: Promise.resolve({ id }) });

const profileRequest = (body: unknown): Request =>
  new Request("http://localhost:3000/api/admin/users/x/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

const fullProfileBody = (over: Record<string, unknown> = {}) => ({
  name: "Rail I1 Creator",
  bioFa: "سرآشپز آزمایشی",
  bioEn: "Rail I1 test creator",
  avatar: "/logo.svg",
  title: null,
  slug: null,
  instagramHandle: HANDLE,
  specialty: "cooking",
  isVerified: true,
  ...over,
});

describe("I1 — schema fields + role vocabulary (live DB)", () => {
  it("1. the new influencer columns exist and round-trip", async () => {
    const row = await db.user.findUnique({
      where: { id: actorId },
      select: {
        instagramHandle: true,
        instagramFollowers: true,
        specialty: true,
        isVerified: true,
        bioFa: true,
        avatar: true,
      },
    });
    expect(row).toEqual({
      instagramHandle: HANDLE,
      instagramFollowers: 12345,
      specialty: "cooking",
      isVerified: true,
      bioFa: "سرآشپز آزمایشی",
      avatar: "/logo.svg",
    });
  });

  it("2. the role vocabulary includes 'influencer'", () => {
    expect(ASSIGNABLE_ROLES).toContain("influencer");
    expect(isAssignableRole("influencer")).toBe(true);
    expect(isInfluencerRole("influencer")).toBe(true);
    expect(isInfluencerRole("editor")).toBe(false);
  });

  it("3. handle uniqueness is case-insensitive (handles stored lowercase)", async () => {
    expect(await isInstagramHandleTaken("RAIL_I1_CREATOR")).toBe(true);
    expect(await isInstagramHandleTaken(HANDLE, actorId)).toBe(false); // own handle
    await expect(
      db.user.create({ data: { email: "rail-i1-dup@test.byte", instagramHandle: HANDLE } }),
    ).rejects.toThrow();
  });
});

describe("I1 — repository helpers (live DB)", () => {
  it("7. findUserByInstagramHandle returns the right influencer", async () => {
    const found = await findUserByInstagramHandle(HANDLE);
    expect(found?.id).toBe(actorId);
    expect(found?.instagramFollowers).toBe(12345);
  });

  it("8. unknown handle → null", async () => {
    expect(await findUserByInstagramHandle("nobody_here")).toBeNull();
  });

  it("9. a handle on a non-influencer role → null", async () => {
    expect(await findUserByInstagramHandle("rail_i1_plain")).toBeNull();
  });

  it("10. updateInfluencerProfile persists changes", async () => {
    const res = await updateInfluencerProfile(actorId, {
      bioEn: "Updated bio",
      specialty: "bakery",
      isVerified: false,
    });
    expect(res).toEqual({ ok: true });
    const row = await db.user.findUnique({
      where: { id: actorId },
      select: { bioEn: true, specialty: true, isVerified: true },
    });
    expect(row).toEqual({ bioEn: "Updated bio", specialty: "bakery", isVerified: false });
  });

  it("11. updateInfluencerProfile rejects an invalid handle", async () => {
    await expect(
      updateInfluencerProfile(actorId, { instagramHandle: "bad handle!" }),
    ).rejects.toThrow();
  });
});

describe("I1 — login credentials + full profile (seed shape)", () => {
  it("12/13. the account authenticates and carries every influencer field", async () => {
    const row = await db.user.findUnique({
      where: { id: actorId },
      select: { passwordHash: true, role: true, instagramHandle: true, specialty: true },
    });
    expect(row?.passwordHash && (await bcrypt.compare(PASSWORD, row.passwordHash))).toBe(true);
    expect(row?.role).toBe("influencer");
    expect(row?.instagramHandle).toBe(HANDLE);
    expect(row?.specialty).not.toBeNull();
  });
});

describe("I1 — profile API (PUT) contract", () => {
  it("saves influencer fields and echoes them", async () => {
    const res = await PUT_Profile(
      profileRequest(fullProfileBody({ instagramHandle: HANDLE, isVerified: true })),
      paramsOf(actorId),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { profile: { instagramHandle: string; isVerified: boolean } };
    expect(body.profile.instagramHandle).toBe(HANDLE);
    expect(body.profile.isVerified).toBe(true);
  });

  it("400 on an invalid handle", async () => {
    const res = await PUT_Profile(
      profileRequest(fullProfileBody({ instagramHandle: "bad handle" })),
      paramsOf(actorId),
    );
    expect(res.status).toBe(400);
  });

  it("409 when the handle is already used by another account", async () => {
    const res = await PUT_Profile(
      profileRequest(fullProfileBody({ instagramHandle: "rail_i1_plain" })),
      paramsOf(actorId),
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "handle_conflict" });
  });

  it("400 when specialty is not a real vertical", async () => {
    const res = await PUT_Profile(
      profileRequest(fullProfileBody({ specialty: "not_a_world" })),
      paramsOf(actorId),
    );
    expect(res.status).toBe(400);
  });
});

describe("I1 — public creator resolution", () => {
  it("14. a valid influencer handle resolves to a public creator", async () => {
    const creator = await findUserByInstagramHandle(HANDLE);
    expect(creator).not.toBeNull();
    expect(creator?.instagramHandle).toBe(HANDLE);
  });

  it("15. a nonexistent handle → null (page 404s)", async () => {
    expect(await findUserByInstagramHandle("ghost_handle")).toBeNull();
  });

  it("16. a non-influencer handle → null (page 404s)", async () => {
    expect(await findUserByInstagramHandle("rail_i1_plain")).toBeNull();
    void plainId;
  });
});
