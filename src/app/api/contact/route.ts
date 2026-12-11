import { NextResponse } from "next/server";
import { readBoundedJson } from "@/lib/bounded-json";
import {
  createContactMessage,
  createContactMessageSchema,
} from "@/lib/contact-messages";
import { rateLimitAsync } from "@/lib/rate-limit";
import { trustedClientIp } from "@/lib/request-security";

const MAX_BODY_BYTES = 16 * 1024;
const WINDOW_MS = 15 * 60_000;
const MAX_REQUESTS_PER_WINDOW = 5;

/**
 * POST /api/contact — public contact form persistence.
 * Rate-limited to 5 submissions / 15 min per trusted client IP
 * (or shared unattributed bucket when no trusted proxy is configured).
 */
export async function POST(request: Request) {
  const ip = trustedClientIp(request.headers);
  const key = ip ? `contact:ip:${ip}` : "contact:unattributed";
  if (!(await rateLimitAsync(key, MAX_REQUESTS_PER_WINDOW, WINDOW_MS))) {
    return NextResponse.json(
      {
        error: "rate_limited",
        message_fa: "تعداد پیام‌های ارسالی زیاد است — لطفاً ۱۵ دقیقه دیگر دوباره تلاش کنید.",
        message_en: "Too many messages sent — please try again in 15 minutes.",
      },
      { status: 429 },
    );
  }

  const body = await readBoundedJson(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return NextResponse.json(
      { error: body.reason === "too_large" ? "too_large" : "invalid_json" },
      { status: body.reason === "too_large" ? 413 : 400 },
    );
  }

  const parsed = createContactMessageSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "invalid_input",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 400 },
    );
  }

  try {
    const created = await createContactMessage(parsed.data);
    return NextResponse.json(
      { ok: true, id: created.id, createdAt: created.createdAt },
      { status: 201 },
    );
  } catch (error) {
    console.error("[api/contact]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
