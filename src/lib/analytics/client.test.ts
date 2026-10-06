/**
 * client.test.ts (I4) — the browser beacon: fires once, dedupes per session,
 * swallows errors (never blocks render).
 */
import { describe, expect, it, vi } from "vitest";

import { analyticsDedupeKey, sendViewBeacon } from "./client";

const fakeStorage = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

describe("I4 — sendViewBeacon", () => {
  it("10. fires the POST once with the right body", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    const storage = fakeStorage();
    const sent = await sendViewBeacon({ entityType: "creator", entityId: "c1", referrer: "https://instagram.com", fetchImpl: fetchImpl as never, storage });
    expect(sent).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/analytics/track");
    expect(JSON.parse(String(init.body))).toEqual({
      entityType: "creator",
      entityId: "c1",
      referrer: "https://instagram.com",
    });
  });

  it("12. dedupes: a second call in the same session does not re-send", async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 204 }));
    const storage = fakeStorage();
    await sendViewBeacon({ entityType: "recipe", entityId: "r1", fetchImpl: fetchImpl as never, storage });
    const second = await sendViewBeacon({ entityType: "recipe", entityId: "r1", fetchImpl: fetchImpl as never, storage });
    expect(second).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    // different entity = different key = sends
    const other = await sendViewBeacon({ entityType: "recipe", entityId: "r2", fetchImpl: fetchImpl as never, storage });
    expect(other).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("11. a failed send resolves false and never throws", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("network down");
    });
    await expect(
      sendViewBeacon({ entityType: "creator", entityId: "c1", fetchImpl: fetchImpl as never, storage: fakeStorage() }),
    ).resolves.toBe(false);
  });

  it("exposes a stable dedupe key", () => {
    expect(analyticsDedupeKey("creator", "c1")).toBe("byte:view:creator:c1");
  });
});
