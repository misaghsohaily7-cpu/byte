/**
 * users.test.ts — the auth-secret fail-closed contract (Rail 1).
 *
 * The whole repository imports Prisma (`db`) at module scope; importing the
 * full module here would drag a client into every test run. The factory is
 * exercised through a small re-export surface instead: vitest evaluates the
 * repo lazily the same way Next does, and the env is snapshot/restored per
 * test so the "byte-dev-secret" fallback never leaks across files.
 *
 * Pins (3 cases):
 *   production  + missing secret → throws (reset links unforgeable)
 *   production  + present secret → works
 *   development + missing secret → falls back silently (dev convenience)
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { nextAuthSecret } from "./users";

/* ProcessEnv types NODE_ENV as read-only; the env is genuinely mutable at
 * runtime — this test's whole contract is flipping it. Cast once. */
const env = process.env as { NODE_ENV?: string; NEXTAUTH_SECRET?: string };

const ORIGINAL_NODE_ENV = env.NODE_ENV;
const ORIGINAL_SECRET = env.NEXTAUTH_SECRET;

describe("Rail 1 — NEXTAUTH_SECRET fail-closed", () => {
  beforeEach(() => {
    env.NODE_ENV = ORIGINAL_NODE_ENV;
    if (ORIGINAL_SECRET !== undefined) env.NEXTAUTH_SECRET = ORIGINAL_SECRET;
    else delete env.NEXTAUTH_SECRET;
  });

  afterEach(() => {
    env.NODE_ENV = ORIGINAL_NODE_ENV;
    if (ORIGINAL_SECRET !== undefined) env.NEXTAUTH_SECRET = ORIGINAL_SECRET;
    else delete env.NEXTAUTH_SECRET;
  });

  it("production + missing NEXTAUTH_SECRET → throws (fail-closed)", () => {
    env.NODE_ENV = "production";
    delete env.NEXTAUTH_SECRET;
    expect(() => nextAuthSecret()).toThrowError(
      "NEXTAUTH_SECRET is required in production",
    );
  });

  it("production + present NEXTAUTH_SECRET → works (no throw)", () => {
    env.NODE_ENV = "production";
    env.NEXTAUTH_SECRET = "test-secret-123";
    expect(() => nextAuthSecret()).not.toThrow();
    expect(Buffer.from(nextAuthSecret()).toString("utf8")).toBe("test-secret-123");
  });

  it("development + missing secret → falls back to the dev constant (no throw)", () => {
    env.NODE_ENV = "development";
    delete env.NEXTAUTH_SECRET;
    expect(() => nextAuthSecret()).not.toThrow();
    expect(Buffer.from(nextAuthSecret()).toString("utf8")).toBe("byte-dev-secret");
  });

  it("production + EMPTY-STRING secret is treated as missing (fail-closed)", () => {
    env.NODE_ENV = "production";
    env.NEXTAUTH_SECRET = "";
    expect(() => nextAuthSecret()).toThrowError(
      "NEXTAUTH_SECRET is required in production",
    );
  });

  it("test runner default (NODE_ENV=test) + missing secret → dev fallback (no throw)", () => {
    delete env.NEXTAUTH_SECRET;
    env.NODE_ENV = "test";
    expect(() => nextAuthSecret()).not.toThrow();
  });
});

