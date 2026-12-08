import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { readBearerFromNextHeaders, verifyMobileAccessToken } from "@/lib/mobile-auth";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";

/**
 * /api/me + /me + /api/v1/me gate — supports BOTH web cookies (NextAuth)
 * and mobile Bearer JWTs (`Authorization: Bearer <token>`), always resolving
 * the live user row and verifying sessionVersion + isActive.
 */
export async function requireLiveMe(): Promise<
  | { ok: true; userId: string; sver: number }
  | { ok: false; res: NextResponse }
> {
  const bearer = await readBearerFromNextHeaders();
  if (bearer.present) {
    const verified = await verifyMobileAccessToken(bearer.token);
    if (!verified.ok) {
      return {
        ok: false,
        res: NextResponse.json({ error: verified.reason }, { status: 401 }),
      };
    }
    const live = await getLiveUser(verified.userId);
    if (!live || !sessionVersionMatches(verified.sver, live)) {
      return {
        ok: false,
        res: NextResponse.json({ error: "session_expired" }, { status: 401 }),
      };
    }
    return { ok: true, userId: live.id, sver: live.sessionVersion };
  }

  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    return {
      ok: false,
      res: NextResponse.json({ error: "unauthorized" }, { status: 401 }),
    };
  }
  if (session?.user?.usernameRequired) {
    return {
      ok: false,
      res: NextResponse.json({ error: "username_required" }, { status: 428 }),
    };
  }
  const live = await getLiveUser(userId);
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) {
    return {
      ok: false,
      res: NextResponse.json(
        { error: "session_expired" },
        { status: 401 },
      ),
    };
  }
  return { ok: true, userId: live.id, sver: live.sessionVersion };
}
