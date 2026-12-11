/**
 * Resolve the live account view used by private account/navigation surfaces.
 *
 * THE live-user path (same contract as me-guard/admin-guard): the JWT is
 * only a pointer — the LIVE row decides. The public header requests this
 * view from a private no-store endpoint after authentication; it is never
 * part of the cacheable public content snapshot.
 *
 *   session → getLiveUser (inactive user ⇒ null) → sessionVersionMatches
 *   (stale token ⇒ null, header shows the login link) → + Partner row
 *   status when present.
 *
 * The result is MINIMAL + SERIALIZABLE (AccountView in
 * src/lib/account-nav.ts); the endpoint adds private/no-store headers.
 */
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { db } from "@/lib/db";
import { getLiveUser, sessionVersionMatches } from "@/lib/repositories/users";
import type { AccountRole, AccountView } from "@/lib/account-nav";

const ROLES: ReadonlySet<string> = new Set(["admin", "editor", "staff", "user"]);

export async function resolveAccount(): Promise<AccountView | null> {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) return null;

  const [live, partner] = await Promise.all([
    getLiveUser(userId), // soft-disabled users read as null
    db.partner.findFirst({
      where: { userId },
      select: { status: true },
    }),
  ]);
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) return null;

  return {
    role: (ROLES.has(live.role) ? live.role : "user") as AccountRole,
    isPartner: partner !== null,
    partnerStatus: partner?.status,
    email: session.user.email ?? "",
    /* D4 — the raw role drives the header's creator/admin square */
    isCreator: live.creatorEnabled || live.role === "influencer",
  };
}

export type { AccountRole, AccountView };
