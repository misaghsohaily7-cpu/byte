/**
 * route.test.ts (I6, creator side) — proof submission against the live DB.
 * Guard + the async handle check are mocked (no real Instagram traffic).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ userId: "", isCreator: true }));

vi.mock("@/lib/admin-guard", () => ({
  requirePanelOrCreator: async () => ({ ok: true, userId: h.userId, role: "user", isCreator: h.isCreator, creatorOnly: h.isCreator }),
}));
vi.mock("@/lib/instagram/check-handle", () => ({
  checkInstagramHandle: async () => ({ result: "blocked", cached: false, checkedAt: 0 }),
}));

import { db } from "@/lib/db";
import { getUserProfile, listVerificationQueue } from "@/lib/repositories/users";
import { POST } from "./route";

const WITH_HANDLE = "rail-i6-with@test.byte";
const NO_HANDLE = "rail-i6-none@test.byte";

const req = (body: unknown) =>
  new Request("http://localhost/api/admin/creator/verification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

let withId = "";
let noneId = "";

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [WITH_HANDLE, NO_HANDLE] } } });
  const a = await db.user.create({
    data: { email: WITH_HANDLE, role: "user", creatorEnabled: true, name: "With", instagramHandle: "rail_i6_with" },
    select: { id: true },
  });
  withId = a.id;
  const b = await db.user.create({
    data: { email: NO_HANDLE, role: "user", creatorEnabled: true, name: "None" },
    select: { id: true },
  });
  noneId = b.id;
});

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [WITH_HANDLE, NO_HANDLE] } } });
});

describe("I6 — creator verification submission", () => {
  it("7/8. stores the proof + note", async () => {
    h.userId = withId;
    const res = await POST(req({ proof: "/uploads/proof-1.jpg", note: "it's me" }));
    expect(res.status).toBe(200);
    const profile = await getUserProfile(withId);
    expect(profile?.verificationProof).toBe("/uploads/proof-1.jpg");
    expect(profile?.verificationNote).toBe("it's me");
  });

  it("9. the request enters the admin queue", async () => {
    const queue = await listVerificationQueue();
    expect(queue.map((r) => r.id)).toContain(withId);
  });

  it("22. a second submission replaces the proof (latest is active)", async () => {
    const res = await POST(req({ proof: "/uploads/proof-2.jpg" }));
    expect(res.status).toBe(200);
    expect((await getUserProfile(withId))?.verificationProof).toBe("/uploads/proof-2.jpg");
  });

  it("10. cannot submit without a handle", async () => {
    h.userId = noneId;
    const res = await POST(req({ proof: "/uploads/x.jpg" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "no_handle" });
  });

  it("24. rejects an empty proof", async () => {
    h.userId = withId;
    const res = await POST(req({ proof: "" }));
    expect(res.status).toBe(400);
  });

  it("rejects unsafe proof URL schemes (javascript:, data:, http:)", async () => {
    h.userId = withId;
    for (const proof of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "http://evil.example/proof.jpg",
      "//evil.example/proof.jpg",
    ]) {
      const res = await POST(req({ proof }));
      expect(res.status, proof).toBe(400);
    }
  });

  it("403 for a non-influencer", async () => {
    h.isCreator = false;
    expect((await POST(req({ proof: "/uploads/x.jpg" }))).status).toBe(403);
    h.isCreator = true;
  });
});
