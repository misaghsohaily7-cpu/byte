import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";

/**
 * /api/me + /me gate (R5a) — session identity + LIVE row + session-version.
 * A password change/reset elsewhere bounces this session with 401
 * session_expired (the MeScreen treats it as signed-out → login).
 */
export async function requireLiveMe(): Promise<
  | { ok: true; userId: string; sver: number }
  | { ok: false; res: NextResponse }
> {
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
