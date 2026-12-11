import { describe, expect, it } from "vitest";
import {
  assertSafeOutboundUrl,
  isPrivateOrInternalIp,
  isSafeOutboundUrlSyntax,
} from "./ssrf-guard";

describe("ssrf-guard", () => {
  it("detects private, loopback, link-local, metadata, and IPv4-mapped IPv6 addresses", () => {
    for (const ip of [
      "127.0.0.1",
      "127.255.255.254",
      "10.0.0.1",
      "172.16.0.1",
      "172.31.255.255",
      "192.168.1.10",
      "169.254.169.254",
      "0.0.0.0",
      "::1",
      "::",
      "fc00::1",
      "fd12:3456::1",
      "fe80::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
      "::ffff:10.0.0.5",
    ]) {
      expect(isPrivateOrInternalIp(ip), ip).toBe(true);
    }

    for (const ip of ["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111"]) {
      expect(isPrivateOrInternalIp(ip), ip).toBe(false);
    }
  });

  it("rejects non-HTTPS, credentials, localhost, internal TLDs, and literal private IPs", () => {
    for (const bad of [
      "http://api.example.com/hook",
      "https://user:pass@api.example.com/hook",
      "https://localhost/hook",
      "https://sub.localhost/hook",
      "https://service.local/hook",
      "https://metadata.google.internal/computeMetadata/v1/",
      "https://127.0.0.1/hook",
      "https://10.1.2.3/hook",
      "https://172.16.0.1/hook",
      "https://192.168.0.1/hook",
      "https://169.254.169.254/latest/meta-data/",
      "https://[::1]/hook",
      "https://[fc00::1]/hook",
      "https://[fe80::1]/hook",
      "https://[::ffff:127.0.0.1]/hook",
      "https://redis/hook",
      "javascript:alert(1)",
    ]) {
      expect(isSafeOutboundUrlSyntax(bad), bad).toBe(false);
    }

    expect(isSafeOutboundUrlSyntax("https://api.example.com/v1/otp")).toBe(true);
    expect(isSafeOutboundUrlSyntax("https://generativelanguage.googleapis.com")).toBe(true);
  });

  it("rejects hostnames that resolve to private/internal IPs and allows public DNS records", async () => {
    const privateLookup = async () => [{ address: "169.254.169.254", family: 4 }];
    expect(await assertSafeOutboundUrl("https://rebind.example.com/hook", privateLookup)).toEqual({
      ok: false,
      reason: "blocked_ip",
    });

    const mixedLookup = async () => [
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.2", family: 4 },
    ];
    expect(await assertSafeOutboundUrl("https://mixed.example.com/hook", mixedLookup)).toEqual({
      ok: false,
      reason: "blocked_ip",
    });

    const failingLookup = async () => {
      throw new Error("ENOTFOUND");
    };
    expect(await assertSafeOutboundUrl("https://missing.example.com/hook", failingLookup)).toEqual({
      ok: false,
      reason: "dns_failed",
    });

    const publicLookup = async () => [{ address: "93.184.216.34", family: 4 }];
    const ok = await assertSafeOutboundUrl("https://api.example.com/hook", publicLookup);
    expect(ok.ok).toBe(true);
  });
});
