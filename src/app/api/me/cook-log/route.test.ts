import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextResponse } from "next/server";

vi.mock("@/lib/me-guard", () => ({ requireLiveMe: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ rateLimitAsync: vi.fn() }));
vi.mock("@/lib/repositories/cook-log", async () => {
  const actual = await vi.importActual<typeof import("@/lib/repositories/cook-log")>(
    "@/lib/repositories/cook-log",
  );
  return {
    ...actual,
    listUserCookLogs: vi.fn(),
    recordUserCookLog: vi.fn(),
    syncUserCookLogs: vi.fn(),
    updateUserCookLog: vi.fn(),
  };
});

import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  listUserCookLogs,
  recordUserCookLog,
  syncUserCookLogs,
  updateUserCookLog,
} from "@/lib/repositories/cook-log";
import { GET, PATCH, POST } from "./route";

const sampleEntry = {
  id: "cl-1",
  recipeSlug: "barbari-bread",
  variationSlug: "classic",
  titleFa: "نان بربری",
  titleEn: "Barbari Bread",
  variationFa: "کلاسیک",
  variationEn: "Classic",
  vertical: "bakery",
  note: null,
  photoUrl: null,
  cookedAt: "2026-12-08T10:00:00.000Z",
  createdAt: "2026-12-08T10:00:00.000Z",
};

describe("/api/me/cook-log", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireLiveMe).mockResolvedValue({ ok: true, userId: "user-1" } as never);
    vi.mocked(rateLimitAsync).mockResolvedValue(true);
  });

  it("blocks unauthenticated requests on GET, POST, and PATCH", async () => {
    const unauth = { ok: false as const, res: NextResponse.json({ error: "unauthorized" }, { status: 401 }) };
    vi.mocked(requireLiveMe).mockResolvedValue(unauth as never);

    expect((await GET(new Request("http://localhost/api/me/cook-log"))).status).toBe(401);
    expect(
      (
        await POST(
          new Request("http://localhost/api/me/cook-log", {
            method: "POST",
            body: JSON.stringify({}),
          }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await PATCH(
          new Request("http://localhost/api/me/cook-log", {
            method: "PATCH",
            body: JSON.stringify({}),
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("GET returns the user's cloud cook logs with no-store header", async () => {
    vi.mocked(listUserCookLogs).mockResolvedValue([sampleEntry]);

    const res = await GET(new Request("http://localhost/api/me/cook-log?limit=25"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ logs: [sampleEntry] });
    expect(listUserCookLogs).toHaveBeenCalledWith("user-1", 25);
  });

  it("POST logs a single cook entry (201) and supports batch sync (200)", async () => {
    vi.mocked(recordUserCookLog).mockResolvedValue(sampleEntry);

    const singleRes = await POST(
      new Request("http://localhost/api/me/cook-log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recipeSlug: "barbari-bread",
          variationSlug: "classic",
          titleFa: "نان بربری",
        }),
      }),
    );
    expect(singleRes.status).toBe(201);
    expect(await singleRes.json()).toEqual({ ok: true, entry: sampleEntry });

    vi.mocked(syncUserCookLogs).mockResolvedValue([sampleEntry]);
    const batchRes = await POST(
      new Request("http://localhost/api/me/cook-log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entries: [
            {
              recipeSlug: "barbari-bread",
              variationSlug: "classic",
              titleFa: "نان بربری",
            },
          ],
        }),
      }),
    );
    expect(batchRes.status).toBe(200);
    expect(await batchRes.json()).toEqual({ ok: true, logs: [sampleEntry] });
  });

  it("POST enforces rate limiting (429) and rejects unsafe photoUrl (400)", async () => {
    vi.mocked(rateLimitAsync).mockResolvedValueOnce(false);
    const limited = await POST(
      new Request("http://localhost/api/me/cook-log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ recipeSlug: "a", variationSlug: "b", titleFa: "c" }),
      }),
    );
    expect(limited.status).toBe(429);

    const badPhoto = await POST(
      new Request("http://localhost/api/me/cook-log", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recipeSlug: "barbari-bread",
          variationSlug: "classic",
          titleFa: "نان بربری",
          photoUrl: "javascript:alert(1)",
        }),
      }),
    );
    expect(badPhoto.status).toBe(400);
  });

  it("PATCH updates own note/photoUrl and returns 404 when not owned", async () => {
    vi.mocked(updateUserCookLog).mockResolvedValueOnce({ ...sampleEntry, note: "عالی" });
    const okRes = await PATCH(
      new Request("http://localhost/api/me/cook-log", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "cl-1", note: "عالی" }),
      }),
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).entry.note).toBe("عالی");

    vi.mocked(updateUserCookLog).mockResolvedValueOnce(null);
    const notFoundRes = await PATCH(
      new Request("http://localhost/api/me/cook-log", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: "other-id", note: "nope" }),
      }),
    );
    expect(notFoundRes.status).toBe(404);
  });
});
