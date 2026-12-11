import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendExpiringSubscriptionReminders } from "@/lib/sms/transactional";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function tokenMatches(provided: string, expected: string): boolean {
  const suppliedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(suppliedHash, expectedHash);
}

function parseBooleanFlag(raw: string | null): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
}

async function parseRequestOptions(request: Request): Promise<{
  dryRun: boolean;
  daysBefore?: number;
}> {
  const url = new URL(request.url);
  let dryRun = parseBooleanFlag(url.searchParams.get("dryRun"));
  let daysBefore: number | undefined;

  const queryDays = url.searchParams.get("daysBefore");
  if (queryDays !== null && queryDays.trim() !== "") {
    const parsed = Number(queryDays);
    if (Number.isFinite(parsed)) daysBefore = Math.trunc(parsed);
  }

  try {
    const rawBody = await request.text();
    if (rawBody.trim()) {
      const body = JSON.parse(rawBody) as {
        dryRun?: unknown;
        daysBefore?: unknown;
      } | null;
      if (body && typeof body === "object") {
        if (typeof body.dryRun === "boolean") {
          dryRun = body.dryRun;
        }
        if (typeof body.daysBefore === "number" && Number.isFinite(body.daysBefore)) {
          daysBefore = Math.trunc(body.daysBefore);
        }
      }
    }
  } catch {
    // Ignore empty or malformed JSON bodies; query/default options apply
  }

  return { dryRun, daysBefore };
}

/**
 * Scheduler entry point for membership expiry reminder SMS.
 * Configure BYTE_MEMBERSHIP_REMINDER_SECRET (or BYTE_CRON_SECRET) and invoke daily.
 */
export async function POST(request: Request) {
  const expected =
    process.env.BYTE_MEMBERSHIP_REMINDER_SECRET?.trim()
    || process.env.BYTE_CRON_SECRET?.trim();
  if (!expected) {
    return NextResponse.json({ error: "scheduler_not_configured" }, { status: 503 });
  }

  const authorization = request.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!provided || !tokenMatches(provided, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const { dryRun, daysBefore } = await parseRequestOptions(request);
  const summary = await sendExpiringSubscriptionReminders({ dryRun, daysBefore });

  return NextResponse.json(
    {
      ok: true,
      scanned: summary.checked,
      sent: summary.sent,
      skipped: summary.skippedAlreadySent + summary.skippedInvalidPhone,
      eligible: summary.eligible,
      failed: summary.failed,
      dryRun: summary.dryRun,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
