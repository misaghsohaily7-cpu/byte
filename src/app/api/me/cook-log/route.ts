import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import { logError } from "@/lib/logger";
import {
  cookLogBatchSchema,
  cookLogInputSchema,
  cookLogPatchSchema,
  listUserCookLogs,
  recordUserCookLog,
  syncUserCookLogs,
  updateUserCookLog,
} from "@/lib/repositories/cook-log";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * /api/me/cook-log — Cloud Cook Log for the live signed-in user.
 *
 * GET   → { logs: CookLogRecord[] }
 * POST  → single cook entry OR { entries: [...] } idempotent batch sync
 * PATCH → update `note` and/or `photoUrl` on caller's own CookLog by `id`
 */

export async function GET(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  const url = new URL(request.url);
  const rawLimit = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(100, Math.floor(rawLimit)) : 50;

  try {
    const logs = await listUserCookLogs(me.userId, limit);
    return NextResponse.json({ logs }, { headers: NO_STORE });
  } catch (error) {
    logError("[api/me/cook-log GET]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}

export async function POST(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  if (!(await rateLimitAsync(`cook-log:${me.userId}`, 30, 15 * 60 * 1000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  try {
    if (body && typeof body === "object" && "entries" in body) {
      const parsed = cookLogBatchSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
      }
      const logs = await syncUserCookLogs(me.userId, parsed.data.entries);
      return NextResponse.json({ ok: true, logs }, { status: 200, headers: NO_STORE });
    }

    const parsed = cookLogInputSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
    }
    const entry = await recordUserCookLog(me.userId, parsed.data);
    return NextResponse.json({ ok: true, entry }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
    }
    logError("[api/me/cook-log POST]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}

export async function PATCH(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  if (!(await rateLimitAsync(`cook-log-patch:${me.userId}`, 30, 15 * 60 * 1000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429, headers: NO_STORE });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  const parsed = cookLogPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
  }

  try {
    const entry = await updateUserCookLog(me.userId, parsed.data.id, {
      note: parsed.data.note,
      photoUrl: parsed.data.photoUrl,
    });
    if (!entry) {
      return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
    }
    return NextResponse.json({ ok: true, entry }, { status: 200, headers: NO_STORE });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json({ error: "invalid_input" }, { status: 400, headers: NO_STORE });
    }
    logError("[api/me/cook-log PATCH]", error, {
      requestId: request.headers.get("x-request-id"),
    });
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}
