import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import { requireLiveMe } from "@/lib/me-guard";
import { readBearerFromNextHeaders, verifyMobileAccessToken } from "@/lib/mobile-auth";
import { rateLimitAsync } from "@/lib/rate-limit";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import {
  getFollowSummary,
  isFollowTargetType,
  toggleFollow,
  unfollowTarget,
} from "@/lib/repositories/follows";

/**
 * /api/follows (Phase 4B) — on-platform Creator & Partner follow system.
 *
 * GET    ?targetType=creator|partner&targetId=<id-or-handle-or-slug>
 *          → { count, following } (public; checks live session if signed in)
 * POST   { targetType, targetId }
 *          → authenticated live user; rate-limited; toggles follow state
 *            and returns { ok: true, following, count }
 * DELETE { targetType, targetId } or query params
 *          → authenticated live user; rate-limited; idempotently unfollows
 *            and returns { ok: true, following: false, count }
 */

const targetSchema = z.object({
  targetType: z.string().refine(isFollowTargetType, "invalid_target_type"),
  targetId: z.string().trim().min(1).max(80),
});

async function resolveOptionalViewerId(): Promise<string | null> {
  const bearer = await readBearerFromNextHeaders().catch(() => ({ present: false as const }));
  if (bearer.present) {
    const verified = await verifyMobileAccessToken(bearer.token);
    if (!verified.ok) return null;
    const live = await getLiveUser(verified.userId);
    if (!live || !sessionVersionMatches(verified.sver, live)) return null;
    return live.id;
  }

  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return null;
  const live = await getLiveUser(userId);
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) return null;
  return live.id;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = targetSchema.safeParse({
    targetType: url.searchParams.get("targetType") ?? "",
    targetId: url.searchParams.get("targetId") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const viewerId = await resolveOptionalViewerId();
    const summary = await getFollowSummary(
      parsed.data.targetType,
      parsed.data.targetId,
      viewerId,
    );
    if (!summary) {
      return NextResponse.json({ error: "target_not_found" }, { status: 404 });
    }
    return NextResponse.json({
      count: summary.count,
      following: summary.following,
    });
  } catch (error) {
    console.error("[api/follows GET]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = targetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  if (!(await rateLimitAsync(`follow:${me.userId}`, 60, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const result = await toggleFollow(
      me.userId,
      parsed.data.targetType,
      parsed.data.targetId,
    );
    if (!result.ok) {
      if (result.error === "target_not_found") {
        return NextResponse.json({ error: "target_not_found" }, { status: 404 });
      }
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return NextResponse.json({
      ok: true,
      following: result.following,
      count: result.count,
    });
  } catch (error) {
    console.error("[api/follows POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const me = await requireLiveMe();
  if (!me.ok) return me.res;

  const url = new URL(request.url);
  let input: unknown = {
    targetType: url.searchParams.get("targetType") ?? "",
    targetId: url.searchParams.get("targetId") ?? "",
  };
  if (!(input as { targetType: string }).targetType && !(input as { targetId: string }).targetId) {
    try {
      input = await request.json();
    } catch {
      return NextResponse.json({ error: "invalid_input" }, { status: 400 });
    }
  }

  const parsed = targetSchema.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  if (!(await rateLimitAsync(`follow:${me.userId}`, 60, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  try {
    const result = await unfollowTarget(
      me.userId,
      parsed.data.targetType,
      parsed.data.targetId,
    );
    if (!result.ok) {
      return NextResponse.json({ error: "target_not_found" }, { status: 404 });
    }
    return NextResponse.json({
      ok: true,
      following: result.following,
      count: result.count,
    });
  } catch (error) {
    console.error("[api/follows DELETE]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
