import { afterEach, describe, expect, it, vi } from "vitest";
import { bufferRequestBodyBounded, hasMultipartBoundary, isCrossOriginMutation, readJsonBodyBounded, trustedClientIp } from "./request-security";

describe("trusted client address", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("never trusts forwarded addresses without an explicit proxy topology", () => {
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "203.0.113.9" }), undefined)).toBeNull();
  });

  it("selects the client observed by the outermost configured trusted proxy hop", () => {
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "203.0.113.5" }), "1")).toBe("203.0.113.5");
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "198.51.100.1, 203.0.113.5" }), "1")).toBe("203.0.113.5");
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "198.51.100.88, 203.0.113.25" }), "2")).toBe("198.51.100.88");
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "spoofed, 198.51.100.88, 203.0.113.25" }), "2")).toBe("198.51.100.88");
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "203.0.113.5" }), "2")).toBeNull();
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "198.51.100.88, 203.0.113.25, 10.0.0.4" }), "9")).toBeNull();
    expect(trustedClientIp(new Headers({ "x-forwarded-for": "not-an-ip" }), "1")).toBeNull();
  });
});

describe("browser mutation origin", () => {
  it("rejects cross-site fetch metadata even when Origin is missing", () => {
    expect(isCrossOriginMutation(new Headers({ "sec-fetch-site": "cross-site" }), "byte.food")).toBe(true);
  });

  it("allows same-host requests and non-browser clients without Origin", () => {
    expect(isCrossOriginMutation(new Headers({ origin: "https://byte.food" }), "https://byte.food")).toBe(false);
    expect(isCrossOriginMutation(new Headers(), "https://byte.food")).toBe(false);
  });

  it("rejects a foreign or malformed Origin", () => {
    expect(isCrossOriginMutation(new Headers({ origin: "https://attacker.example" }), "https://byte.food")).toBe(true);
    expect(isCrossOriginMutation(new Headers({ origin: "http://byte.food" }), "https://byte.food")).toBe(true);
    expect(isCrossOriginMutation(new Headers({ origin: "not a URL" }), "https://byte.food")).toBe(true);
  });
});

describe("bounded request body", () => {
  it("requires a MIME boundary before multipart parsing", () => {
    expect(hasMultipartBoundary("multipart/form-data; boundary=abc123")).toBe(true);
    expect(hasMultipartBoundary("multipart/form-data; charset=utf-8; boundary=\"abc123\"")).toBe(true);
    expect(hasMultipartBoundary("multipart/form-data")).toBe(false);
    expect(hasMultipartBoundary("application/json")).toBe(false);
  });

  it("rejects oversized declared bodies before reading", async () => {
    const request = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-length": "11" },
      body: "01234567890",
    });
    await expect(bufferRequestBodyBounded(request, 10)).resolves.toMatchObject({ ok: false, status: 413 });
  });

  it("enforces the stream limit when content length is absent", async () => {
    const request = new Request("http://localhost/upload", { method: "POST", body: "01234567890" });
    await expect(bufferRequestBodyBounded(request, 10)).resolves.toMatchObject({ ok: false, status: 413 });
  });

  it("returns a replayable request within the limit", async () => {
    const request = new Request("http://localhost/upload", { method: "POST", body: "abc" });
    const buffered = await bufferRequestBodyBounded(request, 10);
    expect(buffered.ok).toBe(true);
    if (buffered.ok) expect(await buffered.request.text()).toBe("abc");
  });

  it("caps JSON before parsing and rejects malformed JSON", async () => {
    const tooLarge = new Request("http://localhost/auth", { method: "POST", body: JSON.stringify({ value: "x".repeat(20) }) });
    await expect(readJsonBodyBounded(tooLarge, 16)).resolves.toMatchObject({ ok: false, status: 413, error: "too_large" });

    const malformed = new Request("http://localhost/auth", { method: "POST", body: "{" });
    await expect(readJsonBodyBounded(malformed, 16)).resolves.toMatchObject({ ok: false, status: 400, error: "invalid_body" });
  });
});
