const MAX_PROXY_HOPS = 8;

function isIpAddress(address: string): boolean {
  const octets = address.split(".");
  if (octets.length === 4 && octets.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255)) return true;
  if (!address.includes(":") || address.includes("%")) return false;
  try {
    return new URL(`http://[${address}]/`).hostname.length > 2;
  } catch {
    return false;
  }
}

/**
 * Return a client address only when the deployment explicitly declares the
 * number of trusted reverse proxies that append to X-Forwarded-For. Without
 * that topology, the header is attacker-controlled and must not be used as
 * an identity or rate-limit key.
 */
export function trustedClientIp(headers: Headers, configuredHops = process.env.BYTE_TRUSTED_PROXY_HOPS): string | null {
  if (!configuredHops || !/^\d+$/.test(configuredHops)) return null;
  const hops = Number(configuredHops);
  if (hops < 1 || hops > MAX_PROXY_HOPS) return null;

  const chain = headers.get("x-forwarded-for")?.split(",").map((part) => part.trim()).filter(Boolean);
  if (!chain?.length || chain.length < hops) return null;
  // Standard reverse proxies append their TCP peer address to X-Forwarded-For,
  // so `hops` trusted proxies append `hops` entries at the right of the chain:
  //   1 hop  (proxy -> app):            `[spoofed...,] client`         -> chain[length - 1]
  //   2 hops (edge -> proxy -> app):    `[spoofed...,] client, edge`   -> chain[length - 2]
  // Picking `chain[chain.length - hops]` selects the peer observed by the
  // outermost trusted proxy and ignores any attacker-supplied prefix.
  const address = chain[chain.length - hops];
  return address && isIpAddress(address) ? address : null;
}

export type BoundedBodyResult =
  | { ok: true; request: Request }
  | { ok: false; status: 400 | 413; error: "invalid_body" | "too_large" };

export type BoundedJsonResult =
  | { ok: true; value: unknown }
  | { ok: false; status: 400 | 413; error: "invalid_body" | "too_large" };

export function hasMultipartBoundary(contentType: string | null): boolean {
  if (!contentType || !/^multipart\/form-data\s*;/i.test(contentType)) return false;
  return /(?:^|;)\s*boundary\s*=\s*(?:"[^"\r\n]+"|[^;\s]+)/i.test(contentType);
}

/**
 * Read at most `maxBytes` before allowing multipart parsing. Content-Length
 * is only an early rejection hint; the stream limit remains authoritative for
 * missing or dishonest lengths.
 */
export async function bufferRequestBodyBounded(request: Request, maxBytes: number): Promise<BoundedBodyResult> {
  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength)) return { ok: false, status: 400, error: "invalid_body" };
    if (Number(contentLength) > maxBytes) return { ok: false, status: 413, error: "too_large" };
  }

  if (!request.body) return { ok: false, status: 400, error: "invalid_body" };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413, error: "too_large" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "invalid_body" };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return {
      ok: true,
      request: new Request(request.url, {
        method: request.method,
        headers: request.headers,
        body: bytes,
      }),
    };
  } catch {
    return { ok: false, status: 400, error: "invalid_body" };
  }
}

/** Parse JSON only after the request body has passed the same hard byte cap. */
export async function readJsonBodyBounded(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const buffered = await bufferRequestBodyBounded(request, maxBytes);
  if (!buffered.ok) return buffered;
  try {
    return { ok: true, value: await buffered.request.json() };
  } catch {
    return { ok: false, status: 400, error: "invalid_body" };
  }
}

/** Reject cross-origin browser mutations. Requests without Origin remain
 * available to non-browser clients; SameSite cookies are the additional
 * browser-side defense for those legacy requests. */
export function isCrossOriginMutation(headers: Headers, expectedOrigin: string | null): boolean {
  const site = headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (site === "cross-site") return true;

  const origin = headers.get("origin");
  if (!origin || !expectedOrigin) return false;
  try {
    return new URL(origin).origin.toLowerCase() !== new URL(expectedOrigin).origin.toLowerCase();
  } catch {
    return true;
  }
}
