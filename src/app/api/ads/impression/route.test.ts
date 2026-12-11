import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  rateLimitAsync: vi.fn(),
  recordAdImpression: vi.fn(),
  recordSponsorImpression: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  rateLimitAsync: mocks.rateLimitAsync,
}));

vi.mock("@/lib/repositories/ads", () => ({
  recordAdImpression: mocks.recordAdImpression,
}));

vi.mock("@/lib/repositories/sponsors", () => ({
  recordSponsorImpression: mocks.recordSponsorImpression,
}));

import { POST } from "./route";

function makeRequest(body: string, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/ads/impression", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  });
}

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
});

describe("POST /api/ads/impression", () => {
  it("increments ad impression for valid kind=ad payload", async () => {
    mocks.rateLimitAsync.mockResolvedValueOnce(true);
    mocks.recordAdImpression.mockResolvedValueOnce(true);

    const res = await POST(makeRequest(JSON.stringify({ kind: "ad", id: "ad-camp-1" })));

    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ ok: true, recorded: true });
    expect(mocks.recordAdImpression).toHaveBeenCalledWith("ad-camp-1");
    expect(mocks.recordSponsorImpression).not.toHaveBeenCalled();
  });

  it("increments sponsor impression for valid kind=sponsor payload", async () => {
    mocks.rateLimitAsync.mockResolvedValueOnce(true);
    mocks.recordSponsorImpression.mockResolvedValueOnce(true);

    const res = await POST(makeRequest(JSON.stringify({ kind: "sponsor", id: "sp-42" })));

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true, recorded: true });
    expect(mocks.recordSponsorImpression).toHaveBeenCalledWith("sp-42");
    expect(mocks.recordAdImpression).not.toHaveBeenCalled();
  });

  it("returns 429 when rate limited and uses trusted IP bucket when configured", async () => {
    vi.stubEnv("BYTE_TRUSTED_PROXY_HOPS", "1");
    mocks.rateLimitAsync.mockResolvedValueOnce(false);

    const res = await POST(
      makeRequest(JSON.stringify({ kind: "ad", id: "ad-1" }), {
        "x-forwarded-for": "203.0.113.10",
      }),
    );

    expect(res.status).toBe(429);
    await expect(res.json()).resolves.toEqual({ error: "rate_limited" });
    expect(mocks.rateLimitAsync).toHaveBeenCalledWith("ad-imp:ip:203.0.113.10", 120, 60_000);
    expect(mocks.recordAdImpression).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid schema or malformed JSON", async () => {
    mocks.rateLimitAsync.mockResolvedValue(true);

    const badKind = await POST(makeRequest(JSON.stringify({ kind: "other", id: "1" })));
    expect(badKind.status).toBe(400);

    const emptyId = await POST(makeRequest(JSON.stringify({ kind: "ad", id: "   " })));
    expect(emptyId.status).toBe(400);

    const malformed = await POST(makeRequest("{not-json"));
    expect(malformed.status).toBe(400);
    expect(mocks.recordAdImpression).not.toHaveBeenCalled();
    expect(mocks.recordSponsorImpression).not.toHaveBeenCalled();
  });
});
