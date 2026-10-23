import { describe, expect, it } from "vitest";
import { pooledDatabaseUrl } from "./db-pool";
describe("database process connection budget", () => {
  it("bounds the default pool without losing connection options", () => {
    const url = new URL(pooledDatabaseUrl("postgresql://example:dummy@localhost/byte?sslmode=require")!);
    expect(url.searchParams.get("connection_limit")).toBe("5");
    expect(url.searchParams.get("sslmode")).toBe("require");
    expect(url.pathname).toBe("/byte");
  });
  it("respects an explicit deployment budget", () => {
    expect(new URL(pooledDatabaseUrl("postgresql://localhost/byte?connection_limit=3", "8")!).searchParams.get("connection_limit")).toBe("3");
    expect(new URL(pooledDatabaseUrl("postgresql://localhost/byte", "8")!).searchParams.get("connection_limit")).toBe("8");
  });
  it("rejects invalid budgets without reporting credentials", () => {
    expect(() => pooledDatabaseUrl("postgresql://localhost/byte", "0")).toThrow("BYTE_DB_CONNECTION_LIMIT");
    expect(pooledDatabaseUrl(undefined)).toBeUndefined();
    expect(pooledDatabaseUrl("prisma://example/key")).toBe("prisma://example/key");
  });
});
