import { lookup } from "node:dns/promises";
import {
  isIpLiteral,
  isPrivateOrInternalIp,
  isSafeOutboundUrlSyntax,
  parseSafeOutboundUrl,
} from "./ssrf-syntax";

export { isPrivateOrInternalIp, isSafeOutboundUrlSyntax, parseSafeOutboundUrl };

/**
 * Server-side SSRF guard for admin-configured outbound URLs (SMS webhooks, AI API bases).
 *
 * Performs syntax/literal-IP validation via `./ssrf-syntax`, then resolves DNS via
 * `node:dns/promises` and rejects if DNS fails or ANY resolved IP is private/internal.
 */

type LookupEntry = { address: string; family: number };
export type OutboundDnsLookup = (
  hostname: string,
  options: { all: true; verbatim: true },
) => Promise<LookupEntry[]>;

export type SafeOutboundResult =
  | { ok: true; url: URL }
  | { ok: false; reason: "invalid_url" | "blocked_host" | "dns_failed" | "blocked_ip" };

export async function assertSafeOutboundUrl(
  raw: string,
  lookupFn?: OutboundDnsLookup,
): Promise<SafeOutboundResult> {
  const url = parseSafeOutboundUrl(raw);
  if (!url) {
    return { ok: false, reason: "blocked_host" };
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIpLiteral(host)) {
    return isPrivateOrInternalIp(host)
      ? { ok: false, reason: "blocked_ip" }
      : { ok: true, url };
  }

  try {
    const resolver = lookupFn ?? (lookup as unknown as OutboundDnsLookup);
    const records = await resolver(host, { all: true, verbatim: true });
    if (!Array.isArray(records) || records.length === 0) {
      return { ok: false, reason: "dns_failed" };
    }
    for (const record of records) {
      if (!record?.address || isPrivateOrInternalIp(record.address)) {
        return { ok: false, reason: "blocked_ip" };
      }
    }
    return { ok: true, url };
  } catch {
    return { ok: false, reason: "dns_failed" };
  }
}
