/**
 * N1 — SERVER-SIDE ACCOUNT RESOLUTION for the public header.
 *
 * THE live-user path (same contract as me-guard/admin-guard): the JWT is
 * only a pointer — the LIVE row decides. Renders the account trigger WITH
 * role server-side (SSR truth, no hydration mismatch — the client only
 * handles open/close and the sign-out transition).
 *
 *   session → getLiveUser (inactive user ⇒ null) → sessionVersionMatches
 *   (stale token ⇒ null, header shows the login link) → + Partner row
 *   status when present.
 *
 * The result is MINIMAL + SERIALIZABLE (AccountView in
 * src/lib/account-nav.ts) — safe to hand to client components.
 *
 * Cost note (deliberate trade, owner spec N1 §1): reading the session in
 * the public shell makes public pages render per-request (the cookie read
 * opts them out of ISR) — the same trade R5b gating ON already takes.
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

  const live = await getLiveUser(userId); // soft-disabled users read as null
  if (!live || !sessionVersionMatches(session?.user?.sver, live)) return null;

  const partner = await db.partner.findFirst({
    where: { userId },
    select: { status: true },
  });

  return {
    role: (ROLES.has(live.role) ? live.role : "user") as AccountRole,
    isPartner: partner !== null,
    partnerStatus: partner?.status,
    email: session.user.email ?? "",
    /* D4 — the raw role drives the header's creator/admin square */
    isCreator: live.role === "influencer",
  };
}

export type { AccountRole, AccountView };
