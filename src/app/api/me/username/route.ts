import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import { setUserUsername } from "@/lib/repositories/usernames";
import { usernameSchema } from "@/lib/username";

/** Username onboarding/update endpoint. It permits Google sessions whose
 * only remaining required step is to choose this public identity. */
export async function PATCH(request: Request) {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const live = await getLiveUser(userId);
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) {
    return NextResponse.json({ error: "session_expired" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = usernameSchema.safeParse(
    body && typeof body === "object" ? (body as { username?: unknown }).username : undefined,
  );
  if (!parsed.success) return NextResponse.json({ error: "invalid_input" }, { status: 400 });

  const result = await setUserUsername(userId, parsed.data);
  if (result === "not_found") return NextResponse.json({ error: "session_expired" }, { status: 401 });
  if (result === "username_taken") return NextResponse.json({ error: result }, { status: 409 });
  return NextResponse.json({ username: result.username });
}
