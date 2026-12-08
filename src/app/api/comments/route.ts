import { NextResponse } from "next/server";
import { z } from "zod";
import { requireLiveMe } from "@/lib/me-guard";
import { rateLimitAsync } from "@/lib/rate-limit";
import {
  commentTargetExists,
  createComment,
  isCommentTarget,
  isSafeCommentPhotoUrl,
  listPublicComments,
  MAX_COMMENT_PHOTO_URL_LEN,
} from "@/lib/repositories/comments";

/**
 * /api/comments (R5a item 4 + Phase 4B) — PUBLIC comment surface.
 *
 * GET  ?contentType=article|variation&contentId=<id>
 *        → published comments only (including `parentId` + `photoUrl`),
 *          newest first (no auth needed).
 * POST { contentType, contentId, text, parentId?, photoUrl? }
 *        → login-gated; rate limit 5/hour/user (sliding window, Redis swap
 *          documented in rate-limit.ts); trusted-user auto-publish policy
 *          (panel/creator/approved partner, verified email, verified SMS, or
 *          ≥1 CookLog → published; otherwise hidden for moderation).
 *          Optional `parentId` enforces 1-level threading on the same published
 *          content target; optional `photoUrl` is SSRF/XSS-validated.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | session_expired | invalid_input | invalid_photo_url |
 *   invalid_parent | rate_limited | target_not_found | server_error
 */

const postSchema = z.object({
  contentType: z.string().refine(isCommentTarget, "invalid_target"),
  contentId: z.string().min(1).max(80),
  text: z.string().trim().min(1).max(1000),
  parentId: z.string().trim().min(1).max(80).nullish(),
  photoUrl: z.string().trim().max(MAX_COMMENT_PHOTO_URL_LEN).nullish(),
});

const querySchema = z.object({
  contentType: z.string().refine(isCommentTarget, "invalid_target"),
  contentId: z.string().min(1).max(80),
});

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    contentType: url.searchParams.get("contentType") ?? "",
    contentId: url.searchParams.get("contentId") ?? "",
  });
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const comments = await listPublicComments(parsed.data.contentType, parsed.data.contentId);
  return NextResponse.json({ comments });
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
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const normalizedPhotoUrl = parsed.data.photoUrl?.trim() || null;
  if (normalizedPhotoUrl && !isSafeCommentPhotoUrl(normalizedPhotoUrl)) {
    return NextResponse.json({ error: "invalid_photo_url" }, { status: 400 });
  }

  // Owner rate limit: 5 comments per hour per account.
  if (!(await rateLimitAsync(`comment:${me.userId}`, 5, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  if (!(await commentTargetExists(parsed.data.contentType, parsed.data.contentId))) {
    return NextResponse.json({ error: "target_not_found" }, { status: 404 });
  }

  try {
    const created = await createComment({
      authorId: me.userId,
      contentType: parsed.data.contentType,
      contentId: parsed.data.contentId,
      text: parsed.data.text,
      parentId: parsed.data.parentId ?? null,
      photoUrl: normalizedPhotoUrl,
    });
    if (!created.ok) {
      if (created.error === "invalid_parent" || created.error === "invalid_photo_url") {
        return NextResponse.json({ error: created.error }, { status: 400 });
      }
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    return NextResponse.json({ ok: true, id: created.id, status: created.status }, { status: 201 });
  } catch (error) {
    console.error("[api/comments POST]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
