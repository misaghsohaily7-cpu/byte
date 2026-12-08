import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { rateLimitAsync } from "@/lib/rate-limit";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import { startGoogleAccountLink } from "@/lib/repositories/google-accounts";
import { bufferRequestBodyBounded } from "@/lib/request-security";

const schema = z.object({ password: z.string().min(1).max(256) });

export async function POST(request: Request) {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId || session.user.usernameRequired) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const live = await getLiveUser(userId);
  if (!live || !sessionVersionMatches(session.user.sver, live)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.json({ error: "google_unavailable" }, { status: 503 });
  }
  if (!(await rateLimitAsync(`google-link:${userId}`, 5, 15 * 60_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });

  const bounded = await bufferRequestBodyBounded(request, 4 * 1024);
  if (!bounded.ok) return NextResponse.json({ error: bounded.error }, { status: bounded.status });
  let body: unknown;
  try { body = await bounded.request.json(); } catch { return NextResponse.json({ error: "invalid_input" }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  const outcome = await startGoogleAccountLink(userId, parsed.data.password);
  if (outcome === "invalid") return NextResponse.json({ error: "reauthentication_failed" }, { status: 403 });
  if (outcome !== "ok") return NextResponse.json({ error: "account_link_unavailable" }, { status: 409 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
