import { NextResponse } from "next/server";
import { z } from "zod";

import { requirePanelOrCreator } from "@/lib/admin-guard";
import {
  getUserProfile,
  isInstagramHandleTaken,
  updateUserProfile,
  resetVerificationForHandleChange,
  runHandleCheck,
} from "@/lib/repositories/users";
import { verticalExists } from "@/lib/repositories/taxonomy";
import { instagramHandleSchema } from "@/lib/schemas/influencer";
import { isSafeMediaUrl } from "@/lib/safe-media-url";
import { revalidateContent } from "@/lib/revalidate-content";
import { revalidatePath } from "next/cache";

/**
 * PUT /api/admin/creator/profile (I2) — the influencer's SELF-SERVICE profile.
 *
 * Editable: instagramHandle, bio Fa/En, avatar, specialty. NOT editable here:
 * instagramFollowers (server-refreshed), isVerified (admin-only), email,
 * password, role. The body schema simply has no fields for those, so a
 * malicious payload cannot set them.
 */

const selfSchema = z.object({
  instagramHandle: instagramHandleSchema.nullable().optional(),
  bioFa: z.string().max(500).nullable().optional(),
  bioEn: z.string().max(500).nullable().optional(),
  avatar: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || isSafeMediaUrl(v), "invalid_media_url")
    .nullable()
    .optional(),
  specialty: z.string().max(40).nullable().optional(),
});

export async function PUT(request: Request) {
  const guard = await requirePanelOrCreator();
  if (!guard.ok) return guard.res;
  if (!guard.isCreator) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }
  const parsed = selfSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const existing = await getUserProfile(guard.userId);
  if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const d = parsed.data;
  const handle = d.instagramHandle !== undefined ? d.instagramHandle : existing.instagramHandle;
  if (handle && handle !== existing.instagramHandle && (await isInstagramHandleTaken(handle, guard.userId))) {
    return NextResponse.json({ error: "handle_conflict" }, { status: 409 });
  }
  if (d.specialty && !(await verticalExists(d.specialty))) {
    return NextResponse.json({ error: "invalid_input", field: "specialty" }, { status: 400 });
  }

  const updated = await updateUserProfile(guard.userId, {
    ...(d.instagramHandle !== undefined ? { instagramHandle: handle } : {}),
    ...(d.bioFa !== undefined ? { bioFa: d.bioFa } : {}),
    ...(d.bioEn !== undefined ? { bioEn: d.bioEn } : {}),
    ...(d.avatar !== undefined ? { avatar: d.avatar } : {}),
    ...(d.specialty !== undefined ? { specialty: d.specialty } : {}),
  });
  if (!updated) return NextResponse.json({ error: "not_found" }, { status: 404 });

  revalidateContent();
  if (handle && handle !== existing.instagramHandle) revalidatePath(`/creators/${encodeURIComponent(handle)}`);
  if (d.instagramHandle !== undefined && existing.instagramHandle && existing.instagramHandle !== handle) {
    revalidatePath(`/creators/${encodeURIComponent(existing.instagramHandle)}`);
    /* I6 — a handle change invalidates any prior verification (Level → 0)
       and kicks off a fresh, non-blocking existence check. */
    await resetVerificationForHandleChange(guard.userId);
    if (handle) void runHandleCheck(guard.userId, handle);
  }

  return NextResponse.json({
    profile: {
      instagramHandle: updated.instagramHandle,
      instagramFollowers: updated.instagramFollowers,
      bioFa: updated.bioFa,
      bioEn: updated.bioEn,
      avatar: updated.avatar,
      specialty: updated.specialty,
      isVerified: updated.isVerified,
    },
  });
}
