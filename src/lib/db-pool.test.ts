import { describe, expect, it } from "vitest";
import {
  DEFAULT_DB_CONNECT_TIMEOUT,
  DEFAULT_DB_CONNECTION_LIMIT,
  DEFAULT_DB_POOL_TIMEOUT,
  pooledDatabaseUrl,
} from "./db-pool";

describe("database process connection budget", () => {
  it("bounds the default pool and adds resilient timeouts without losing connection options", () => {
    const url = new URL(
      pooledDatabaseUrl("postgresql://example:dummy@localhost/byte?sslmode=require")!,
    );
    expect(url.searchParams.get("connection_limit")).toBe(DEFAULT_DB_CONNECTION_LIMIT);
    expect(url.searchParams.get("connect_timeout")).toBe(DEFAULT_DB_CONNECT_TIMEOUT);
    expect(url.searchParams.get("pool_timeout")).toBe(DEFAULT_DB_POOL_TIMEOUT);
    expect(url.searchParams.get("sslmode")).toBe("require");
    expect(url.pathname).toBe("/byte");
  });

  it("applies cold-start and pool-starvation defaults to Neon pooler URLs", () => {
    const neonUrl =
      "postgresql://neondb_owner:pass@ep-cool-rain-123456-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true";
    const url = new URL(pooledDatabaseUrl(neonUrl)!);
    expect(url.hostname).toBe("ep-cool-rain-123456-pooler.eu-central-1.aws.neon.tech");
    expect(url.searchParams.get("sslmode")).toBe("require");
    expect(url.searchParams.get("pgbouncer")).toBe("true");
    expect(url.searchParams.get("connection_limit")).toBe("12");
    expect(url.searchParams.get("connect_timeout")).toBe("15");
    expect(url.searchParams.get("pool_timeout")).toBe("20");
  });

  it("handles postgres:// protocol identically to postgresql://", () => {
    const url = new URL(pooledDatabaseUrl("postgres://user:pass@db.example.com:5432/byte")!);
    expect(url.searchParams.get("connection_limit")).toBe("12");
    expect(url.searchParams.get("connect_timeout")).toBe("15");
    expect(url.searchParams.get("pool_timeout")).toBe("20");
  });

  it("respects an explicit deployment budget and explicit URL timeout overrides", () => {
    const explicitAll = new URL(
      pooledDatabaseUrl(
        "postgresql://localhost/byte?connection_limit=3&connect_timeout=45&pool_timeout=60",
        "8",
        { connectTimeout: "10", poolTimeout: "10" },
      )!,
    );
    expect(explicitAll.searchParams.get("connection_limit")).toBe("3");
    expect(explicitAll.searchParams.get("connect_timeout")).toBe("45");
    expect(explicitAll.searchParams.get("pool_timeout")).toBe("60");

    const customArgs = new URL(
      pooledDatabaseUrl("postgresql://localhost/byte", "8", {
        connectTimeout: "25",
        poolTimeout: "30",
      })!,
    );
    expect(customArgs.searchParams.get("connection_limit")).toBe("8");
    expect(customArgs.searchParams.get("connect_timeout")).toBe("25");
    expect(customArgs.searchParams.get("pool_timeout")).toBe("30");
  });

  it("never overrides explicit zero pool_timeout or custom connect_timeout already in the URL", () => {
    const url = new URL(
      pooledDatabaseUrl("postgresql://localhost/byte?pool_timeout=0&connect_timeout=5")!,
    );
    expect(url.searchParams.get("pool_timeout")).toBe("0");
    expect(url.searchParams.get("connect_timeout")).toBe("5");
    expect(url.searchParams.get("connection_limit")).toBe("12");
  });

  it("rejects invalid budgets and timeout options without reporting credentials", () => {
    expect(() => pooledDatabaseUrl("postgresql://user:supersecret@localhost/byte", "0")).toThrow(
      "BYTE_DB_CONNECTION_LIMIT",
    );
    expect(() => pooledDatabaseUrl("postgresql://user:supersecret@localhost/byte", "101")).toThrow(
      "BYTE_DB_CONNECTION_LIMIT",
    );
    expect(() =>
      pooledDatabaseUrl("postgresql://user:supersecret@localhost/byte", "12", {
        connectTimeout: "0",
      }),
    ).toThrow("connect_timeout");
    expect(() =>
      pooledDatabaseUrl("postgresql://user:supersecret@localhost/byte", "12", {
        poolTimeout: "999",
      }),
    ).toThrow("pool_timeout");
  });

  it("returns undefined, empty, and non-postgres URLs untouched", () => {
    expect(pooledDatabaseUrl(undefined)).toBeUndefined();
    expect(pooledDatabaseUrl("")).toBe("");
    expect(pooledDatabaseUrl("prisma://example/key")).toBe("prisma://example/key");
    expect(pooledDatabaseUrl("file:./dev.db")).toBe("file:./dev.db");
    expect(pooledDatabaseUrl("https://example.com/db")).toBe("https://example.com/db");
  });

  it("throws a sanitized error on invalid URLs without leaking embedded credentials", () => {
    const malformed = "postgresql://admin:TopSecretPass99!@bad host name:abc/byte";
    let caught: Error | null = null;
    try {
      pooledDatabaseUrl(malformed);
    } catch (err) {
      caught = err as Error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught?.message).toBe("DATABASE_URL is not a valid URL");
    expect(caught?.message).not.toContain("TopSecretPass99!");
    expect(caught?.message).not.toContain("admin");
  });
});
