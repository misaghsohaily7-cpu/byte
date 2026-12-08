import { NextResponse } from "next/server";
import { z } from "zod";

import { requirePanelOrCreator } from "@/lib/admin-guard";
import {
  getUserProfile,
  requestVerification,
  runHandleCheck,
} from "@/lib/repositories/users";
import { isSafeMediaUrl } from "@/lib/safe-media-url";

/**
 * POST /api/admin/creator/verification (I6) — an influencer submits proof
 * (a screenshot URL) + an optional note for admin review. Requires a handle
 * to already be set (nothing to verify otherwise). The existence check runs
 * ASYNC and never blocks the response.
 */
export const runtime = "nodejs";

const bodySchema = z.object({
  proof: z.string().trim().min(1).max(500).refine(isSafeMediaUrl, "invalid_media_url"),
  note: z.string().trim().max(500).nullable().optional(),
});

export async function POST(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!guard.isCreator) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const profile = await getUserProfile(guard.userId);
  if (!profile) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (!profile.instagramHandle) {
    return NextResponse.json({ error: "no_handle" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const ok = await requestVerification(guard.userId, {
    proof: parsed.data.proof,
    note: parsed.data.note ?? null,
  });
  if (!ok) return NextResponse.json({ error: "not_found" }, { status: 404 });

  /* best-effort, non-blocking: refresh the automated check while it's queued */
  void runHandleCheck(guard.userId, profile.instagramHandle);

  return NextResponse.json({ ok: true });
}
