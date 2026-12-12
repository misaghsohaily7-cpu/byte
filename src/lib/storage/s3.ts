import crypto from "node:crypto";
import type { PresignedPutResult, StorageProvider, StoredObject } from "./index";

const SAFE_KEY_RE = /^[a-z0-9][a-z0-9._-]{0,127}$/i;
const EMPTY_PAYLOAD_SHA256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export type S3Config = {
  bucket: string;
  region: string;
  endpoint: string;
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string | null;
  keyPrefix: string;
  timeoutMs: number;
};

export function assertSafeStorageKey(key: string): void {
  if (!SAFE_KEY_RE.test(key)) {
    throw new Error("invalid_storage_key");
  }
}

export function resolveS3Config(
  env: Record<string, string | undefined> = process.env,
): S3Config {
  const bucket = (env.S3_BUCKET ?? "").trim();
  if (!bucket) throw new Error("s3_config_missing:S3_BUCKET");

  const accessKeyId = (env.S3_ACCESS_KEY_ID ?? "").trim();
  if (!accessKeyId) throw new Error("s3_config_missing:S3_ACCESS_KEY_ID");

  const secretAccessKey = (env.S3_SECRET_ACCESS_KEY ?? "").trim();
  if (!secretAccessKey) throw new Error("s3_config_missing:S3_SECRET_ACCESS_KEY");

  const region = (env.S3_REGION ?? "").trim() || "us-east-1";
  const rawEndpoint = (env.S3_ENDPOINT ?? "").trim().replace(/\/+$/, "");
  const endpoint = rawEndpoint || `https://s3.${region}.amazonaws.com`;

  const rawPathStyle = (env.S3_FORCE_PATH_STYLE ?? "").trim().toLowerCase();
  const forcePathStyle = rawPathStyle === "true"
    ? true
    : rawPathStyle === "false"
      ? false
      : Boolean(rawEndpoint);

  const rawPublic = (env.S3_PUBLIC_BASE_URL ?? "").trim().replace(/\/+$/, "");
  const publicBaseUrl = rawPublic || null;

  const keyPrefix = (env.S3_KEY_PREFIX ?? "uploads").trim().replace(/^\/+|\/+$/g, "");

  const parsedTimeout = Number(env.S3_TIMEOUT_MS);
  const timeoutMs = Number.isFinite(parsedTimeout)
    ? Math.min(60_000, Math.max(1_000, Math.floor(parsedTimeout)))
    : 15_000;

  return {
    bucket,
    region,
    endpoint,
    forcePathStyle,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
    keyPrefix,
    timeoutMs,
  };
}

function encodeRfc3986(segment: string): string {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeCanonicalPath(segments: string[]): string {
  return "/" + segments.filter(Boolean).map(encodeRfc3986).join("/");
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString(); // YYYY-MM-DDTHH:mm:ss.sssZ
  const dateStamp = iso.slice(0, 10).replace(/-/g, "");
  const timeStamp = iso.slice(11, 19).replace(/:/g, "");
  return {
    amzDate: `${dateStamp}T${timeStamp}Z`,
    dateStamp,
  };
}

function hmacSha256(key: string | Buffer, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function buildObjectSegments(config: S3Config, key: string): string[] {
  return config.keyPrefix ? [...config.keyPrefix.split("/"), key] : [key];
}

function buildTargetUrl(config: S3Config, key: string): { url: URL; canonicalUri: string } {
  const base = new URL(config.endpoint);
  const baseSegments = base.pathname.split("/").filter(Boolean);
  const objectSegments = buildObjectSegments(config, key);

  if (config.forcePathStyle) {
    const canonicalUri = encodeCanonicalPath([...baseSegments, config.bucket, ...objectSegments]);
    const target = new URL(base.origin);
    target.pathname = canonicalUri;
    return { url: target, canonicalUri };
  }

  const canonicalUri = encodeCanonicalPath([...baseSegments, ...objectSegments]);
  const target = new URL(base.origin);
  target.hostname = `${config.bucket}.${base.hostname}`;
  target.pathname = canonicalUri;
  return { url: target, canonicalUri };
}

export function signS3Request(params: {
  method: "PUT" | "DELETE" | "HEAD";
  config: S3Config;
  key: string;
  payload?: Buffer;
  extraHeaders?: Record<string, string>;
  now?: Date;
}): { url: string; headers: Record<string, string> } {
  const { method, config, key, payload, extraHeaders = {}, now = new Date() } = params;
  const { url, canonicalUri } = buildTargetUrl(config, key);
  const { amzDate, dateStamp } = formatAmzDate(now);
  const payloadHash = payload && payload.length > 0 ? sha256Hex(payload) : EMPTY_PAYLOAD_SHA256;

  const signedHeaderMap: Record<string, string> = {
    host: url.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };

  for (const [k, v] of Object.entries(extraHeaders)) {
    const lower = k.trim().toLowerCase();
    if (lower) {
      signedHeaderMap[lower] = v.trim();
    }
  }

  const sortedHeaderNames = Object.keys(signedHeaderMap).sort();
  const canonicalHeaders = sortedHeaderNames
    .map((name) => `${name}:${signedHeaderMap[name]}\n`)
    .join("");
  const signedHeaders = sortedHeaderNames.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, config.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const requestHeaders: Record<string, string> = {
    Authorization: authorization,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  for (const [k, v] of Object.entries(extraHeaders)) {
    requestHeaders[k] = v;
  }

  return {
    url: url.toString(),
    headers: requestHeaders,
  };
}

function buildPublicObjectUrl(config: S3Config, key: string): string {
  const objectPath = buildObjectSegments(config, key)
    .map(encodeRfc3986)
    .join("/");
  if (config.publicBaseUrl) {
    return `${config.publicBaseUrl}/${objectPath}`;
  }
  return buildTargetUrl(config, key).url.toString();
}

/**
 * Generates an AWS SigV4 query-signed PUT URL so the browser can upload
 * large media directly to S3 / R2 / ArvanCloud without hitting Next.js body caps.
 */
export function presignS3Put(params: {
  config: S3Config;
  key: string;
  mime: string;
  expiresInSeconds?: number;
  now?: Date;
}): PresignedPutResult {
  const { config, key, mime, expiresInSeconds = 600, now = new Date() } = params;
  assertSafeStorageKey(key);
  const { url, canonicalUri } = buildTargetUrl(config, key);
  const { amzDate, dateStamp } = formatAmzDate(now);
  const expiresIn = Math.min(3600, Math.max(60, Math.floor(expiresInSeconds)));
  const cleanMime = mime.trim();
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const signedHeaders = "content-type;host";
  const canonicalHeaders = `content-type:${cleanMime}\nhost:${url.host}\n`;

  const queryEntries: Array<[string, string]> = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${config.accessKeyId}/${credentialScope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(expiresIn)],
    ["X-Amz-SignedHeaders", signedHeaders],
  ];
  const canonicalQueryString = queryEntries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join("&");

  const canonicalRequest = [
    "PUT",
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmacSha256(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, config.region);
  const kService = hmacSha256(kRegion, "s3");
  const kSigning = hmacSha256(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  return {
    key,
    uploadUrl: `${url.origin}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`,
    publicUrl: buildPublicObjectUrl(config, key),
    headers: { "Content-Type": cleanMime },
    expiresIn,
  };
}

export class S3Adapter implements StorageProvider {
  readonly driver = "s3" as const;
  private readonly config: S3Config;
  private readonly fetchImpl: typeof fetch;

  constructor(config: S3Config, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  private publicUrl(key: string): string {
    return buildPublicObjectUrl(this.config, key);
  }

  presignPut(key: string, mime: string, expiresInSeconds = 600): PresignedPutResult {
    return presignS3Put({
      config: this.config,
      key,
      mime,
      expiresInSeconds,
    });
  }

  async put(key: string, data: Buffer, mime: string): Promise<StoredObject> {
    assertSafeStorageKey(key);
    const signed = signS3Request({
      method: "PUT",
      config: this.config,
      key,
      payload: data,
      extraHeaders: {
        "Content-Type": mime,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });

    const res = await this.fetchImpl(signed.url, {
      method: "PUT",
      headers: signed.headers,
      body: new Uint8Array(data),
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`s3_put_failed:${res.status}`);
    }

    return {
      key,
      url: this.publicUrl(key),
    };
  }

  async delete(key: string): Promise<void> {
    assertSafeStorageKey(key);
    const signed = signS3Request({
      method: "DELETE",
      config: this.config,
      key,
    });

    const res = await this.fetchImpl(signed.url, {
      method: "DELETE",
      headers: signed.headers,
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });

    if (res.status === 200 || res.status === 204 || res.status === 404) {
      return;
    }

    throw new Error(`s3_delete_failed:${res.status}`);
  }

  async exists(key: string): Promise<boolean> {
    assertSafeStorageKey(key);
    const signed = signS3Request({
      method: "HEAD",
      config: this.config,
      key,
    });

    const res = await this.fetchImpl(signed.url, {
      method: "HEAD",
      headers: signed.headers,
      signal: AbortSignal.timeout(this.config.timeoutMs),
    });

    if (res.status === 200) return true;
    if (res.status === 404) return false;
    throw new Error(`s3_exists_failed:${res.status}`);
  }
}
