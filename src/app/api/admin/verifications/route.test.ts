/**
 * route.test.ts (I6, admin side) — the verify/reject decision against the
 * live DB. requireAdmin is mockable to exercise the guard.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ ok: true, userId: "admin-1" }));

vi.mock("@/lib/admin-guard", () => ({
  requireAdmin: async () =>
    h.ok ? { ok: true, userId: h.userId } : { ok: false, res: new Response(null, { status: 403 }) },
}));
vi.mock("@/lib/revalidate-content", () => ({ revalidateContent: () => [] }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { db } from "@/lib/db";
import { getUserProfile, listVerificationQueue, resetVerificationForHandleChange } from "@/lib/repositories/users";
import { POST } from "./[id]/route";

const EMAIL_A = "rail-i6-a@test.byte";
const EMAIL_B = "rail-i6-b@test.byte";

const req = (body: unknown) =>
  new Request("http://localhost/api/admin/verifications/x", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const paramsOf = (id: string) => ({ params: Promise.resolve({ id }) });

let aId = "";
let bId = "";

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
  const a = await db.user.create({
    data: {
      email: EMAIL_A,
      role: "user", creatorEnabled: true,
      name: "A",
      instagramHandle: "rail_i6_a",
      instagramFollowers: 50000,
      verificationProof: "/uploads/a.jpg",
      handleCheckResult: "blocked", // blocked check must NOT prevent verify
    },
    select: { id: true },
  });
  aId = a.id;
  const b = await db.user.create({
    data: { email: EMAIL_B, role: "user", creatorEnabled: true, name: "B", instagramHandle: "rail_i6_b", verificationProof: "/uploads/b.jpg" },
    select: { id: true },
  });
  bId = b.id;
});

afterAll(async () => {
  await db.user.deleteMany({ where: { email: { in: [EMAIL_A, EMAIL_B] } } });
});

describe("I6 — admin verification decision", () => {
  it("11. the queue lists unverified influencers with proof", async () => {
    const queue = await listVerificationQueue();
    const ids = queue.map((r) => r.id);
    expect(ids).toContain(aId);
    expect(ids).toContain(bId);
    expect(queue.find((r) => r.id === aId)?.handleCheckResult).toBe("blocked");
  });

  it("12/13/21. verify sets isVerified + verifiedAt + verifiedBy (even when blocked)", async () => {
    const res = await POST(req({ action: "verify" }), paramsOf(aId));
    expect(res.status).toBe(200);
    const p = await getUserProfile(aId);
    expect(p?.isVerified).toBe(true);
    expect(p?.verifiedAt).toBeTruthy();
    expect(p?.verifiedBy).toBe(h.userId);
    // no longer in the queue
    expect((await listVerificationQueue()).map((r) => r.id)).not.toContain(aId);
  });

  it("14/15. reject records the note and clears the proof", async () => {
    const res = await POST(req({ action: "reject", note: "blurred screenshot" }), paramsOf(bId));
    expect(res.status).toBe(200);
    const p = await getUserProfile(bId);
    expect(p?.isVerified).toBe(false);
    expect(p?.verificationNote).toBe("blurred screenshot");
    expect(p?.verificationProof).toBeNull(); // must re-upload
  });

  it("16. a non-admin gets 403", async () => {
    h.ok = false;
    const res = await POST(req({ action: "verify" }), paramsOf(aId));
    expect(res.status).toBe(403);
    h.ok = true;
  });

  it("23. changing the handle resets verification state", async () => {
    await resetVerificationForHandleChange(aId);
    const p = await getUserProfile(aId);
    expect(p?.isVerified).toBe(false);
    expect(p?.verifiedAt).toBeNull();
    expect(p?.verifiedBy).toBeNull();
    expect(p?.verificationProof).toBeNull();
    expect(p?.handleCheckResult).toBeNull();
  });
});
