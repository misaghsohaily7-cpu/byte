import { NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit } from "@/lib/rate-limit";
import { verifyEmail } from "@/lib/repositories/email-verification";

const schema = z.object({ token: z.string().min(20).max(4096) });

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  if (!rateLimit(`verify-email:${parsed.data.token.slice(0, 40)}`, 5, 15 * 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  try {
    if (!(await verifyEmail(parsed.data.token))) {
      return NextResponse.json({ error: "invalid_or_expired" }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/auth/verify-email] verification failed");
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
