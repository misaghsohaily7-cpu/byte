import { NextResponse } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireLiveMe: vi.fn(),
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
}));

vi.mock("@/lib/me-guard", () => ({
  requireLiveMe: mocks.requireLiveMe,
}));

vi.mock("@/lib/db", () => ({
  db: {
    user: {
      findUnique: mocks.userFindUnique,
      update: mocks.userUpdate,
    },
  },
}));

import { GET, PATCH } from "./route";

afterEach(() => {
  vi.clearAllMocks();
});

describe("/api/me/sms-preferences", () => {
  it("enforces requireLiveMe on GET and PATCH", async () => {
    const unauth = NextResponse.json({ error: "unauthorized" }, { status: 401 });
    mocks.requireLiveMe.mockResolvedValue({ ok: false, res: unauth });

    const getRes = await GET();
    expect(getRes.status).toBe(401);

    const patchRes = await PATCH(
      new Request("http://localhost:3000/api/me/sms-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ smsOptOut: true }),
      }),
    );
    expect(patchRes.status).toBe(401);
  });

  it("returns current smsOptOut flag on GET", async () => {
    mocks.requireLiveMe.mockResolvedValueOnce({ ok: true, userId: "u-1", sver: 0 });
    mocks.userFindUnique.mockResolvedValueOnce({ smsOptOut: true });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    await expect(res.json()).resolves.toEqual({ smsOptOut: true });
    expect(mocks.userFindUnique).toHaveBeenCalledWith({
      where: { id: "u-1" },
      select: { smsOptOut: true },
    });
  });

  it("validates payload and updates User.smsOptOut on PATCH", async () => {
    mocks.requireLiveMe.mockResolvedValue({ ok: true, userId: "u-1", sver: 0 });

    const badRes = await PATCH(
      new Request("http://localhost:3000/api/me/sms-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ smsOptOut: "yes" }),
      }),
    );
    expect(badRes.status).toBe(400);
    expect(mocks.userUpdate).not.toHaveBeenCalled();

    mocks.userUpdate.mockResolvedValueOnce({ smsOptOut: true });
    const okRes = await PATCH(
      new Request("http://localhost:3000/api/me/sms-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ smsOptOut: true }),
      }),
    );
    expect(okRes.status).toBe(200);
    await expect(okRes.json()).resolves.toEqual({ ok: true, smsOptOut: true });
    expect(mocks.userUpdate).toHaveBeenCalledWith({
      where: { id: "u-1" },
      data: { smsOptOut: true },
      select: { smsOptOut: true },
    });
  });
});
