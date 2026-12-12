import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getStorage } from "./index";
import { S3Adapter, presignS3Put, resolveS3Config, signS3Request } from "./s3";

const S3_ENV_KEYS = [
  "MEDIA_DRIVER",
  "S3_BUCKET",
  "S3_REGION",
  "S3_ENDPOINT",
  "S3_FORCE_PATH_STYLE",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_PUBLIC_BASE_URL",
  "S3_KEY_PREFIX",
  "S3_TIMEOUT_MS",
] as const;

describe("S3 storage adapter", () => {
  const savedEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    for (const key of S3_ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of S3_ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  it("produces deterministic AWS SigV4 headers with credential scope and payload hash", () => {
    const config = resolveS3Config({
      S3_BUCKET: "byte-media",
      S3_REGION: "us-east-1",
      S3_ENDPOINT: "https://s3.ir-thr-at1.arvanstorage.ir",
      S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
      S3_SECRET_ACCESS_KEY: "secret-key-example",
    });

    const payload = Buffer.from("hello-byte", "utf8");
    const fixedDate = new Date("2026-12-04T12:00:00.000Z");

    const signed1 = signS3Request({
      method: "PUT",
      config,
      key: "20261204-abc123.png",
      payload,
      extraHeaders: { "Content-Type": "image/png" },
      now: fixedDate,
    });
    const signed2 = signS3Request({
      method: "PUT",
      config,
      key: "20261204-abc123.png",
      payload,
      extraHeaders: { "Content-Type": "image/png" },
      now: fixedDate,
    });

    expect(signed1.url).toBe("https://s3.ir-thr-at1.arvanstorage.ir/byte-media/uploads/20261204-abc123.png");
    expect(signed1.headers.Authorization).toBe(signed2.headers.Authorization);
    expect(signed1.headers.Authorization).toContain(
      "AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/20261204/us-east-1/s3/aws4_request",
    );
    expect(signed1.headers.Authorization).toContain(
      "SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date",
    );
    expect(signed1.headers["x-amz-date"]).toBe("20261204T120000Z");
    expect(signed1.headers["x-amz-content-sha256"]).toHaveLength(64);
  });

  it("uploads with CDN publicBaseUrl, Content-Type, Cache-Control, and falls back to endpoint URL when omitted", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));

    const cdnConfig = resolveS3Config({
      S3_BUCKET: "byte-media",
      S3_ENDPOINT: "https://acct.r2.cloudflarestorage.com/",
      S3_ACCESS_KEY_ID: "key1",
      S3_SECRET_ACCESS_KEY: "sec1",
      S3_PUBLIC_BASE_URL: "https://cdn.byte.ir/",
    });
    const cdnAdapter = new S3Adapter(cdnConfig, fetchMock);
    const storedCdn = await cdnAdapter.put("20261204-deadbeef.webp", Buffer.from("webp"), "image/webp");

    expect(storedCdn).toEqual({
      key: "20261204-deadbeef.webp",
      url: "https://cdn.byte.ir/uploads/20261204-deadbeef.webp",
    });
    const [, reqInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(reqInit.method).toBe("PUT");
    expect(reqInit.headers).toMatchObject({
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
    });

    const directConfig = resolveS3Config({
      S3_BUCKET: "byte-media",
      S3_ENDPOINT: "https://s3.ir-thr-at1.arvanstorage.ir",
      S3_ACCESS_KEY_ID: "key1",
      S3_SECRET_ACCESS_KEY: "sec1",
    });
    const directAdapter = new S3Adapter(directConfig, fetchMock);
    const storedDirect = await directAdapter.put("20261204-feedface.jpg", Buffer.from("jpg"), "image/jpeg");

    expect(storedDirect).toEqual({
      key: "20261204-feedface.jpg",
      url: "https://s3.ir-thr-at1.arvanstorage.ir/byte-media/uploads/20261204-feedface.jpg",
    });
  });

  it("handles delete idempotency and exists checks, and throws on upstream errors", async () => {
    const config = resolveS3Config({
      S3_BUCKET: "byte-media",
      S3_ACCESS_KEY_ID: "key1",
      S3_SECRET_ACCESS_KEY: "sec1",
    });

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    const adapter = new S3Adapter(config, fetchMock);

    await expect(adapter.delete("20261204-a.png")).resolves.toBeUndefined();
    await expect(adapter.delete("20261204-b.png")).resolves.toBeUndefined();
    await expect(adapter.delete("20261204-c.png")).rejects.toThrow("s3_delete_failed:500");

    await expect(adapter.exists("20261204-d.png")).resolves.toBe(true);
    await expect(adapter.exists("20261204-e.png")).resolves.toBe(false);
  });

  it("rejects traversal storage keys before calling fetch", async () => {
    const config = resolveS3Config({
      S3_BUCKET: "byte-media",
      S3_ACCESS_KEY_ID: "key1",
      S3_SECRET_ACCESS_KEY: "sec1",
    });
    const fetchMock = vi.fn();
    const adapter = new S3Adapter(config, fetchMock);

    await expect(adapter.put("../secret.png", Buffer.from("x"), "image/png")).rejects.toThrow("invalid_storage_key");
    await expect(adapter.delete("../secret.png")).rejects.toThrow("invalid_storage_key");
    await expect(adapter.exists("sub/secret.png")).rejects.toThrow("invalid_storage_key");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("resolves local by default, s3 when configured, and fails fast when MEDIA_DRIVER=s3 misses vars", () => {
    expect(getStorage().driver).toBe("local");

    process.env.MEDIA_DRIVER = "s3";
    expect(() => getStorage()).toThrow("s3_config_missing:S3_BUCKET");

    process.env.S3_BUCKET = "byte-media";
    process.env.S3_ACCESS_KEY_ID = "key1";
    process.env.S3_SECRET_ACCESS_KEY = "sec1";
    expect(getStorage().driver).toBe("s3");
  });

  it("generates deterministic SigV4 presigned PUT URLs with clamped expiry and traversal guard", () => {
    const cdnConfig = resolveS3Config({
      S3_BUCKET: "byte-media",
      S3_REGION: "us-east-1",
      S3_ENDPOINT: "https://s3.ir-thr-at1.arvanstorage.ir",
      S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
      S3_SECRET_ACCESS_KEY: "secret-key-example",
      S3_PUBLIC_BASE_URL: "https://cdn.byte.food",
    });

    const fixedDate = new Date("2026-12-12T10:00:00.000Z");
    const presigned1 = presignS3Put({
      config: cdnConfig,
      key: "20261212-clip1234.mp4",
      mime: "video/mp4",
      expiresInSeconds: 99999,
      now: fixedDate,
    });
    const presigned2 = presignS3Put({
      config: cdnConfig,
      key: "20261212-clip1234.mp4",
      mime: "video/mp4",
      expiresInSeconds: 3600,
      now: fixedDate,
    });

    expect(presigned1.uploadUrl).toBe(presigned2.uploadUrl);
    expect(presigned1.expiresIn).toBe(3600);
    expect(presigned1.publicUrl).toBe("https://cdn.byte.food/uploads/20261212-clip1234.mp4");
    expect(presigned1.headers).toEqual({ "Content-Type": "video/mp4" });
    expect(presigned1.uploadUrl).toContain("X-Amz-Algorithm=AWS4-HMAC-SHA256");
    expect(presigned1.uploadUrl).toContain("X-Amz-Credential=AKIAEXAMPLE%2F20261212%2Fus-east-1%2Fs3%2Faws4_request");
    expect(presigned1.uploadUrl).toContain("X-Amz-Date=20261212T100000Z");
    expect(presigned1.uploadUrl).toContain("X-Amz-Expires=3600");
    expect(presigned1.uploadUrl).toContain("X-Amz-SignedHeaders=content-type%3Bhost");
    expect(presigned1.uploadUrl).toMatch(/X-Amz-Signature=[a-f0-9]{64}$/);

    const fallbackConfig = resolveS3Config({
      S3_BUCKET: "byte-media",
      S3_ENDPOINT: "https://s3.ir-thr-at1.arvanstorage.ir",
      S3_ACCESS_KEY_ID: "AKIAEXAMPLE",
      S3_SECRET_ACCESS_KEY: "secret-key-example",
    });
    const fallbackRes = new S3Adapter(fallbackConfig).presignPut("20261212-clip1234.mp4", "video/mp4", 10);
    expect(fallbackRes.expiresIn).toBe(60);
    expect(fallbackRes.publicUrl).toBe("https://s3.ir-thr-at1.arvanstorage.ir/byte-media/uploads/20261212-clip1234.mp4");

    expect(() =>
      presignS3Put({ config: cdnConfig, key: "../evil.mp4", mime: "video/mp4" }),
    ).toThrow("invalid_storage_key");
  });
});
