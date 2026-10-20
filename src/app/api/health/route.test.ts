import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: { $queryRaw: vi.fn() } }));

import { db } from "@/lib/db";
import { GET } from "./route";

describe("GET /api/health", () => {
  beforeEach(() => vi.mocked(db.$queryRaw).mockReset());

  it("returns ready without exposing database details", async () => {
    vi.mocked(db.$queryRaw).mockResolvedValueOnce([{ "?column?": 1 }] as never);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("returns a generic 503 when the database is unreachable", async () => {
    vi.mocked(db.$queryRaw).mockRejectedValueOnce(new Error("private database host"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "unavailable" });
  });
});
