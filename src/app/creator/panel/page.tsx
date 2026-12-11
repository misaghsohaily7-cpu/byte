import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getAdminMfaStatus } from "@/lib/admin-guard";
import { db } from "@/lib/db";
import { creatorStats } from "@/lib/influencer-access";
import { getCreatorTotalViews } from "@/lib/repositories/analytics";
import { listCreatorRecipes } from "@/lib/repositories/recipes";
import {
  getLiveUser,
  getUserProfile,
  isAdminRole,
  isPanelRole,
  sessionVersionMatches,
} from "@/lib/repositories/users";
import { gatherTierSignals } from "@/lib/tiers/tier-helpers";
import { isActivityTier, nextActivityTier, tierProgress } from "@/lib/tiers/tier-types";
import { CreatorPanelClient } from "@/components/panels/creator-panel-client";
import { RolePanelShell } from "@/components/panels/role-panel-shell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "پنل کریتور — Creator Panel",
  robots: { index: false, follow: false },
};

export default async function CreatorPanelPage() {
  const session = await getServerSession(authOptions).catch(() => null);
  const userId = session?.user?.id;
  if (!userId) redirect("/login?callbackUrl=%2Fcreator%2Fpanel");

  const live = await getLiveUser(userId);
  if (!live || !live.isActive) redirect("/login?callbackUrl=%2Fcreator%2Fpanel");
  if (!sessionVersionMatches(session?.user?.sver, live)) redirect("/login?callbackUrl=%2Fcreator%2Fpanel");

  const isAdmin = isAdminRole(live.role);
  const isStaffEditor = isPanelRole(live.role);
  const ownCreatorEnabled = live.creatorEnabled || live.role === "influencer";
  if (!isStaffEditor && !ownCreatorEnabled) redirect("/auth/role-redirect");

  if (isAdmin) {
    const mfaStatus = await getAdminMfaStatus(userId, session.user.adminSessionId);
    if (mfaStatus !== "verified") redirect("/admin/security");
  }

  let targetUserId = userId;
  let previewTargetLabel: string | undefined;

  if (isAdmin && !ownCreatorEnabled) {
    const sampleCreator =
      (await db.user.findFirst({
        where: { creatorEnabled: true, isActive: true },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, username: true },
      })) ??
      (await db.user.findFirst({
        where: { role: "editor", isActive: true },
        orderBy: { createdAt: "asc" },
        select: { id: true, name: true, username: true },
      }));

    if (sampleCreator) {
      targetUserId = sampleCreator.id;
      previewTargetLabel = sampleCreator.username ?? sampleCreator.name ?? "کریتور نمونه";
    }
  }

  const canManagePlaylists = isStaffEditor;
  const hasCreatorTools = isAdmin || ownCreatorEnabled;

  const [profile, recipes, totalViews, signals, playlists] = await Promise.all([
    getUserProfile(targetUserId),
    listCreatorRecipes(targetUserId),
    getCreatorTotalViews(targetUserId),
    gatherTierSignals(targetUserId),
    canManagePlaylists
      ? db.contentPlaylist.findMany({
          where: isAdmin ? undefined : { createdById: targetUserId },
          orderBy: [{ updatedAt: "desc" }],
          take: 8,
          select: {
            id: true,
            slug: true,
            titleFa: true,
            titleEn: true,
            published: true,
            pendingData: true,
            _count: { select: { items: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const stats = creatorStats(recipes);
  const tier = isActivityTier(profile?.activityTier) ? profile.activityTier : "bronze";
  const nextTier = nextActivityTier(tier);
  const requirements = nextTier ? tierProgress(signals, nextTier) : [];

  const roleLabelFa =
    isAdmin && !ownCreatorEnabled
      ? "مدیر اصلی (پیش‌نمایش)"
      : isStaffEditor && ownCreatorEnabled
        ? "ادیتور و کریتور"
        : isStaffEditor
          ? "ادیتور محتوا"
          : "کریتور محتوا";
  const roleLabelEn =
    isAdmin && !ownCreatorEnabled
      ? "Admin (Preview)"
      : isStaffEditor && ownCreatorEnabled
        ? "Editor & Creator"
        : isStaffEditor
          ? "Content Editor"
          : "Creator";

  return (
    <RolePanelShell
      userName={session.user.name ?? profile?.name ?? live.role}
      roleLabelFa={roleLabelFa}
      roleLabelEn={roleLabelEn}
      isAdminPreview={isAdmin && !ownCreatorEnabled}
      previewTargetLabel={previewTargetLabel}
      canManagePlaylists={canManagePlaylists}
      hasCreatorTools={hasCreatorTools}
    >
      <CreatorPanelClient
        displayName={profile?.name ?? session.user.name ?? "Creator"}
        avatar={profile?.avatar ?? null}
        isVerified={Boolean(profile?.isVerified)}
        handle={profile?.instagramHandle ?? null}
        stats={stats}
        totalViews={totalViews}
        tier={tier}
        nextTier={nextTier}
        requirements={requirements}
        graceUntil={profile?.tierGraceUntil ?? null}
        recipes={recipes.slice(0, 8).map((r) => ({
          id: r.id,
          slug: r.slug,
          titleFa: r.titleFa,
          titleEn: r.titleEn,
          published: r.published,
          approvalStatus: r.approvalStatus,
        }))}
        playlists={playlists.map((p) => ({
          id: p.id,
          slug: p.slug,
          titleFa: p.titleFa,
          titleEn: p.titleEn,
          published: p.published,
          hasPending: Boolean(p.pendingData),
          itemCount: p._count.items,
        }))}
        canManagePlaylists={canManagePlaylists}
        hasCreatorTools={hasCreatorTools}
      />
    </RolePanelShell>
  );
}
