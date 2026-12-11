import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimitAsync } from "@/lib/rate-limit";
import { verifyEmail } from "@/lib/repositories/email-verification";
import { readJsonBodyBounded } from "@/lib/request-security";

const schema = z.object({ token: z.string().min(20).max(4096) });
const MAX_AUTH_BODY = 8 * 1024;

export async function POST(request: Request) {
  const bounded = await readJsonBodyBounded(request, MAX_AUTH_BODY);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error === "too_large" ? "too_large" : "invalid_input" }, { status: bounded.status });
  const body = bounded.value;
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  if (!(await rateLimitAsync(`verify-email:${parsed.data.token.slice(0, 40)}`, 5, 15 * 60_000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  try {
    if (!(await verifyEmail(parsed.data.token))) {
      return NextResponse.json({ error: "invalid_or_expired" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    console.error("[api/auth/verify-email] verification failed");
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
