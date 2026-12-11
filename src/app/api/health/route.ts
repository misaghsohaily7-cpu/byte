import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { redisPing } from "@/lib/redis";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Non-sensitive readiness probe: confirms that the app can reach Postgres and reports Redis status. */
export async function GET() {
  const [dbResult, redisResult] = await Promise.allSettled([
    db.$queryRaw`SELECT 1`,
    redisPing(),
  ]);

  const dbOk = dbResult.status === "fulfilled";
  const redis = redisResult.status === "fulfilled" ? redisResult.value : "degraded";

  if (dbOk) {
    return NextResponse.json(
      { status: "ok", checks: { db: "ok", redis } },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  return NextResponse.json(
    { status: "unavailable", checks: { db: "unavailable", redis } },
    { status: 503, headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
