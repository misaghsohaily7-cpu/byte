import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: { $queryRaw: vi.fn() } }));
vi.mock("@/lib/redis", () => ({ redisPing: vi.fn() }));

import { db } from "@/lib/db";
import { redisPing } from "@/lib/redis";
import { GET } from "./route";

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.mocked(db.$queryRaw).mockReset();
    vi.mocked(redisPing).mockReset();
  });

  it("returns 200 with db ok and redis unconfigured when Redis is not set up", async () => {
    vi.mocked(db.$queryRaw).mockResolvedValueOnce([{ "?column?": 1 }] as never);
    vi.mocked(redisPing).mockResolvedValueOnce("unconfigured");

    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ok",
      checks: { db: "ok", redis: "unconfigured" },
    });
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
  });

  it("returns 200 with db ok and redis ok when both dependencies are healthy", async () => {
    vi.mocked(db.$queryRaw).mockResolvedValueOnce([{ "?column?": 1 }] as never);
    vi.mocked(redisPing).mockResolvedValueOnce("ok");

    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ok",
      checks: { db: "ok", redis: "ok" },
    });
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
  });

  it("returns 200 with db ok and redis degraded when Redis ping fails", async () => {
    vi.mocked(db.$queryRaw).mockResolvedValueOnce([{ "?column?": 1 }] as never);
    vi.mocked(redisPing).mockResolvedValueOnce("degraded");

    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "ok",
      checks: { db: "ok", redis: "degraded" },
    });
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
  });

  it("returns a generic 503 when the database is unreachable without leaking error details", async () => {
    vi.mocked(db.$queryRaw).mockRejectedValueOnce(new Error("private database host"));
    vi.mocked(redisPing).mockResolvedValueOnce("ok");

    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      status: "unavailable",
      checks: { db: "unavailable", redis: "ok" },
    });
    expect(response.headers.get("cache-control")).toBe("no-store, max-age=0");
  });
});
