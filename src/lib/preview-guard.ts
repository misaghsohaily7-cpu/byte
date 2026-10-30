/**
 * preview-guard.ts — Rail E8: SERVER-side viewer resolution for the draft
 * preview routes. Mirrors requirePanel's contract (JWT is a pointer, the
 * LIVE row decides; sessionVersion gate included) but returns a PAGE-facing
 * decision instead of a NextResponse.
 */
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { requireRecipeAuthor } from "@/lib/admin-guard";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import { previewAccessDecision, type PreviewAccess } from "@/lib/editor/preview-access";

export interface PreviewViewer {
  access: PreviewAccess;
  userId: string | null;
  /** live role (null when unauthenticated) — for the 403 card's copy */
  role: string | null;
}

export async function resolvePreviewViewer(recipeSlug: string): Promise<PreviewViewer> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id ?? null;
  if (!userId) return { access: "login", userId: null, role: null };

  const live = await getLiveUser(userId);
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) {
    // stale token / deactivated user — treat as a signed-out visitor
    return { access: "login", userId: null, role: null };
  }
  const roleAccess = previewAccessDecision(live.role, live.creatorEnabled);
  if (roleAccess !== "allow") return { access: roleAccess, userId, role: live.role };

  // Reuse the authoritative recipe editing guard: it checks live role,
  // session version, ownership for non-admins, and admin MFA before the
  // draft is fetched. A foreign draft is indistinguishable from a missing one.
  const recipeAccess = await requireRecipeAuthor(recipeSlug);
  if (!recipeAccess.ok) {
    return {
      access: recipeAccess.res.status === 404 ? "not_found" : "forbidden",
      userId,
      role: live.role,
    };
  }
  return { access: "allow", userId, role: live.role };
}
