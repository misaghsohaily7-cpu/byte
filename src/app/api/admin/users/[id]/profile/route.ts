import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-guard";
import {
  getUserProfile,
  isUserSlugTaken,
  updateUserProfile,
} from "@/lib/repositories/users";
import { revalidateContent } from "@/lib/revalidate-content";
import { revalidatePath } from "next/cache";

/**
 * PUT /api/admin/users/[id]/profile (C1) — public author-profile editor.
 * ADMIN-ONLY (requireAdmin — real 403 for editors/staff; profile edits
 * are a privileged operation alongside role management).
 *
 * Edits ONLY public profile fields (name/bio/avatar/title/slug) — never
 * email/role/password/sessionVersion (own guarded flows).
 *
 * Slug rules: optional; when set it must be 2-64 chars of [a-z0-9-] and
 * unique across users (409 slug_conflict). Null clears → the user stops
 * being publicly attributable (badges/profile disappear; content keeps
 * working via SetNull-style nullable linkage).
 *
 * Revalidation: full content sweep (badges on article/recipe pages are
 * part of the (site) surface) + the /writers/[slug] pages for the OLD and
 * NEW slug.
 *
 * Error contract (JSON): { error: "code" }
 *   unauthorized | forbidden | invalid_input | not_found |
 *   slug_conflict | server_error
 */

const profileSchema = z.object({
  name: z.string().trim().min(2).max(40).nullable(),
  bioFa: z.string().max(500).nullable(),
  bioEn: z.string().max(500).nullable(),
  avatar: z.string().max(500).nullable(),
  title: z.string().max(80).nullable(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{2,64}$/, "invalid_slug")
    .nullable(),
});

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if (!guard.ok) return guard.res;

  const { id } = await params;
  const existing = await getUserProfile(id);
  if (!existing) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  const parsed = profileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_input" }, { status: 400 });
  }

  try {
    const d = parsed.data;
    if (d.slug && d.slug !== existing.slug && (await isUserSlugTaken(d.slug, id))) {
      return NextResponse.json({ error: "slug_conflict" }, { status: 409 });
    }

    const updated = await updateUserProfile(id, {
      name: d.name,
      bioFa: d.bioFa,
      bioEn: d.bioEn,
      avatar: d.avatar,
      title: d.title,
      slug: d.slug,
    });
    if (!updated) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    // badges live on the content surface; the profile page lives under
    // /writers/[slug] — purge both old and new slug paths
    revalidateContent();
    revalidatePath(`/writers/${encodeURIComponent(d.slug ?? "")}`);
    if (existing.slug && existing.slug !== d.slug) {
      revalidatePath(`/writers/${encodeURIComponent(existing.slug)}`);
    }

    return NextResponse.json({
      profile: {
        id: updated.id,
        email: updated.email,
        role: updated.role,
        name: updated.name,
        bioFa: updated.bioFa,
        bioEn: updated.bioEn,
        avatar: updated.avatar,
        title: updated.title,
        slug: updated.slug,
      },
    });
  } catch (error) {
    console.error("[api/admin/users/[id]/profile PUT]", error);
    return NextResponse.json({ error: "server_error" }, { status: 500 });
  }
}
