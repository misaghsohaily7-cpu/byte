import { accountCodeFor, resolvePanelKind } from "@/lib/account-identity";
import { v1Error, v1Ok, wrapLegacyResponseAsV1 } from "@/lib/api/v1";
import { db } from "@/lib/db";
import { logError } from "@/lib/logger";
import { requireLiveMe } from "@/lib/me-guard";
import { resolveViewer } from "@/lib/membership";

export const dynamic = "force-dynamic";

/** GET /api/v1/me — authenticated account profile, unique codes, active tier & shelf counts. */
export async function GET() {
  const gate = await requireLiveMe();
  if (!gate.ok) return wrapLegacyResponseAsV1(gate.res);
  const userId = gate.userId;

  try {
    const [user, viewer, favorites, formulas, comments, orders, cookLogs] = await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          username: true,
          name: true,
          role: true,
          accountCode: true,
          creatorEnabled: true,
          smsOptOut: true,
          createdAt: true,
          partner: { select: { id: true, slug: true, partnerCode: true, businessName: true, status: true } },
        },
      }),
      resolveViewer(),
      db.favorite.count({ where: { userId } }),
      db.savedFormula.count({ where: { userId } }),
      db.comment.count({ where: { authorId: userId } }),
      db.shopOrder.count({ where: { userId, status: { not: "DRAFT" } } }),
      db.cookLog.count({ where: { userId } }),
    ]);

    if (!user) {
      return v1Error("unauthorized", 401);
    }

    const partner = (user as { partner?: { id: string; slug: string; partnerCode?: string | null; businessName: string; status: string } | null }).partner ?? null;
    const accountCode =
      (user as { accountCode?: string | null }).accountCode ??
      accountCodeFor({
        userId: user.id,
        role: user.role,
        partnerId: partner?.id ?? null,
      });
    const panel = resolvePanelKind({
      role: user.role,
      creatorEnabled: (user as { creatorEnabled?: boolean }).creatorEnabled ?? false,
      hasPartner: Boolean(partner),
    });

    return v1Ok(
      {
        user: {
          ...user,
          smsOptOut: Boolean((user as { smsOptOut?: boolean | null }).smsOptOut),
          accountCode,
          panel,
          partner: partner
            ? {
                ...partner,
                code: partner.partnerCode ?? accountCodeFor({ userId: "", role: "user", partnerId: partner.id }),
              }
            : null,
        },
        membership: {
          accessLevel: viewer.accessLevel,
          tier: viewer.accessLevel === "pro" ? "pro" : viewer.accessLevel === "club" ? "club" : "free",
          code: viewer.membershipCode ?? null,
          expiresAt: viewer.expiresAt ?? null,
          unlocked: viewer.unlocked,
          via: viewer.via,
        },
        counts: { favorites, formulas, comments, orders, cookLogs },
      },
      { cache: "private" },
    );
  } catch (error) {
    logError("[api/v1/me GET]", error);
    return v1Error("server_error", 500);
  }
}
