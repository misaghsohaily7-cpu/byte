/**
 * Pure-JS SSRF URL/IP syntax validation helpers (client-bundle safe).
 *
 * Enforces:
 * - Strict `https:` protocol, no embedded credentials
 * - Blocks literal loopback, RFC1918 private, link-local/cloud-metadata, ULA,
 *   and IPv4-mapped IPv6 addresses
 * - Blocks `localhost`, `*.localhost`, `*.local`, `*.internal`, and single-label hostnames
 *
 * For full runtime DNS-resolved SSRF checks on the server, use `assertSafeOutboundUrl`
 * from `@/lib/ssrf-guard`.
 */

function parseIpv4(input: string): [number, number, number, number] | null {
  const parts = input.split(".");
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!];
}

function isPrivateIpv4Tuple([a, b, c]: [number, number, number, number]): boolean {
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // 192.0.0.0/24, TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a >= 224) return true; // multicast / reserved / broadcast
  return false;
}

function parseIpv6(raw: string): number[] | null {
  let input = raw.trim().toLowerCase();
  if (input.startsWith("[") && input.endsWith("]")) {
    input = input.slice(1, -1);
  }
  const zoneIdx = input.indexOf("%");
  if (zoneIdx !== -1) {
    input = input.slice(0, zoneIdx);
  }
  if (!input.includes(":")) return null;

  // Handle embedded trailing IPv4 (e.g. ::ffff:127.0.0.1)
  let tailGroups: number[] = [];
  const lastColon = input.lastIndexOf(":");
  const maybeIpv4 = input.slice(lastColon + 1);
  if (maybeIpv4.includes(".")) {
    const v4 = parseIpv4(maybeIpv4);
    if (!v4) return null;
    tailGroups = [(v4[0] << 8) | v4[1], (v4[2] << 8) | v4[3]];
    input = input.slice(0, lastColon);
    if (input.endsWith(":")) {
      input = `${input}:`.replace(/:::$/, "::");
    }
  }

  const doubleColonParts = input.split("::");
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(":");
    const out: number[] = [];
    for (const tok of tokens) {
      if (!/^[0-9a-f]{1,4}$/.test(tok)) return null;
      out.push(parseInt(tok, 16));
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseSide(doubleColonParts[0]!);
    if (!groups) return null;
    const all = [...groups, ...tailGroups];
    return all.length === 8 ? all : null;
  }

  const left = parseSide(doubleColonParts[0]!);
  const right = parseSide(doubleColonParts[1]!);
  if (!left || !right) return null;

  const missing = 8 - (left.length + right.length + tailGroups.length);
  if (missing < 1) return null;
  return [...left, ...Array<number>(missing).fill(0), ...right, ...tailGroups];
}

function isPrivateIpv6Groups(g: number[]): boolean {
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const allZeroPrefix6 = g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0;
  // :: (unspecified) and ::1 (loopback)
  if (allZeroPrefix6 && g6 === 0 && (g7 === 0 || g7 === 1)) return true;
  // ::/96 IPv4-compatible (deprecated)
  if (allZeroPrefix6) {
    return isPrivateIpv4Tuple([(g6 >> 8) & 0xff, g6 & 0xff, (g7 >> 8) & 0xff, g7 & 0xff]);
  }
  // ::ffff:0:0/96 IPv4-mapped IPv6
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return isPrivateIpv4Tuple([(g6 >> 8) & 0xff, g6 & 0xff, (g7 >> 8) & 0xff, g7 & 0xff]);
  }
  // 64:ff9b::/96 NAT64 well-known prefix
  if (g0 === 0x0064 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return isPrivateIpv4Tuple([(g6 >> 8) & 0xff, g6 & 0xff, (g7 >> 8) & 0xff, g7 & 0xff]);
  }
  // fc00::/7 (unique local)
  if ((g0 & 0xfe00) === 0xfc00) return true;
  // fe80::/10 (link-local)
  if ((g0 & 0xffc0) === 0xfe80) return true;
  // fec0::/10 (site-local, deprecated)
  if ((g0 & 0xffc0) === 0xfec0) return true;
  // ff00::/8 (multicast)
  if ((g0 & 0xff00) === 0xff00) return true;
  return false;
}

/** Returns true if the given IPv4 or IPv6 literal is loopback, private, link-local, metadata, or reserved. */
export function isPrivateOrInternalIp(address: string): boolean {
  const cleaned = address.trim().replace(/^\[|\]$/g, "");
  const v4 = parseIpv4(cleaned);
  if (v4) return isPrivateIpv4Tuple(v4);
  const v6 = parseIpv6(cleaned);
  if (v6) return isPrivateIpv6Groups(v6);
  return false;
}

export function isIpLiteral(hostname: string): boolean {
  const cleaned = hostname.replace(/^\[|\]$/g, "");
  return parseIpv4(cleaned) !== null || parseIpv6(cleaned) !== null;
}

function isBlockedHostname(rawHost: string): boolean {
  const host = rawHost.trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.+$/, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.goog"
  ) {
    return true;
  }
  if (isIpLiteral(host)) {
    return isPrivateOrInternalIp(host);
  }
  // Reject single-label hostnames (e.g. `redis`, `postgres`, `metadata`).
  if (!host.includes(".")) return true;
  return false;
}

/** Synchronous syntax + literal-IP/hostname SSRF check suitable for Zod config schemas. */
export function parseSafeOutboundUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (isBlockedHostname(url.hostname)) return null;
  return url;
}

export function isSafeOutboundUrlSyntax(raw: string): boolean {
  return parseSafeOutboundUrl(raw) !== null;
}
