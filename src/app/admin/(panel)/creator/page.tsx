import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, Clock, Eye, FilePen, Plus } from "lucide-react";

import { getPanelViewer } from "@/lib/panel-viewer";
import { getUserProfile } from "@/lib/repositories/users";
import { listCreatorRecipes } from "@/lib/repositories/recipes";
import { getCreatorTotalViews } from "@/lib/repositories/analytics";
import { gatherTierSignals } from "@/lib/tiers/tier-helpers";
import {
  isActivityTier,
  nextActivityTier,
  tierProgress,
  TIER_BENEFITS,
  TIER_CONFIG,
} from "@/lib/tiers/tier-types";
import { creatorStats } from "@/lib/influencer-access";
import { formatCount } from "@/lib/creator-format";
import { CreatorStatusBadge } from "@/components/admin/creator-status-badge";

/**
 * /admin/creator (I2) — the CREATOR DASHBOARD. Friendly, low-jargon home for
 * an influencer: who they are, how their work is doing, and one obvious next
 * action. Reads only the viewer's OWN row + recipes (author-scoped).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Creator studio — BYTE",
  robots: { index: false, follow: false },
};

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}) {
  return (
    <div className="border-2 border-ink bg-surface p-4 shadow-hard">
      <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </p>
      <p className={`mt-1 font-mono text-4xl font-bold leading-none ${tone}`}>
        {typeof value === "number" ? String(value).padStart(2, "0") : value}
      </p>
    </div>
  );
}

export default async function CreatorDashboardPage() {
  const viewer = await getPanelViewer();
  if (!viewer) return null;

  const [profile, recipes, totalViews, signals] = await Promise.all([
    getUserProfile(viewer.userId),
    listCreatorRecipes(viewer.userId),
    getCreatorTotalViews(viewer.userId),
    gatherTierSignals(viewer.userId),
  ]);
  const stats = creatorStats(recipes);
  const recent = recipes.slice(0, 5);
  const handle = profile?.instagramHandle ?? null;
  const displayName = profile?.name ?? "creator";
  const tier = isActivityTier(profile?.activityTier) ? profile.activityTier : "bronze";
  const nextTier = nextActivityTier(tier);
  const requirements = nextTier ? tierProgress(signals, nextTier) : [];
  const graceUntil = profile?.tierGraceUntil ?? null;

  return (
    <div className="space-y-6" dir="ltr">
      {/* ── welcome banner ── */}
      <section className="border-2 border-ink bg-surface p-5 shadow-hard">
        <div className="flex flex-wrap items-center gap-4">
          {profile?.avatar ? (
            <img
              src={profile.avatar}
              alt={displayName}
              width={64}
              height={64}
              className="h-16 w-16 shrink-0 rounded-full border-2 border-ink object-cover shadow-hard-sm"
            />
          ) : (
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-surface-dim font-mono text-xl font-bold text-ink-soft shadow-hard-sm">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 font-display text-2xl font-bold">
              Welcome back, {displayName}!
              {profile?.isVerified && (
                <BadgeCheck className="h-5 w-5 text-brand" aria-label="Verified creator" />
              )}
            </h1>
            <p className="mt-1 font-mono text-[11px] uppercase tracking-wider text-ink-soft">
              {handle ? `@${handle}` : "no handle yet — add one in My Profile"}
              {" · "}
              {stats.published} published · {stats.awaiting} in review
            </p>
          </div>
        </div>
        {stats.published > 0 && (
          <p className="mt-4 border-2 border-leaf-deep bg-leaf/10 px-3 py-2 font-mono text-xs text-leaf-deep">
            <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" aria-hidden />
            Great job! {stats.published} of your recipe{stats.published === 1 ? "" : "s"} {stats.published === 1 ? "is" : "are"} live.
          </p>
        )}
      </section>

      {/* ── quick stats ── */}
      <section aria-label="Your recipe stats" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total views" value={formatCount(totalViews)} icon={Eye} tone="text-brand-deep" />
        <StatCard label="Published" value={stats.published} icon={CheckCircle2} tone="text-leaf-deep" />
        <StatCard label="Awaiting approval" value={stats.awaiting} icon={Clock} tone="text-crust" />
        <StatCard label="Drafts" value={stats.drafts} icon={FilePen} tone="text-ink" />
      </section>

      {/* ── I8 creator tier card ── */}
      <section aria-label="Your creator tier" className="border-2 border-ink bg-surface p-4 shadow-hard">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">🏆 Your creator tier</h2>
          <span className={`inline-flex items-center gap-1 border-2 px-2 py-1 font-mono text-[11px] font-bold uppercase tracking-widest ${TIER_CONFIG[tier].chip}`}>
            {TIER_CONFIG[tier].icon} {TIER_CONFIG[tier].label}
          </span>
        </div>

        {graceUntil && (
          <p className="mt-3 border-2 border-brand bg-brand/10 p-2 font-mono text-[11px] text-brand-deep" role="status">
            ⚠ Your {TIER_CONFIG[tier].label} status is at risk — keep publishing before{" "}
            {graceUntil.slice(0, 10)} to keep it.
          </p>
        )}

        {nextTier ? (
          <div className="mt-3 space-y-1.5">
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              Progress to {TIER_CONFIG[nextTier].label}
            </p>
            <ul className="space-y-1">
              {requirements.map((r) => (
                <li key={r.key} className="flex items-center gap-2 font-mono text-xs">
                  <span aria-hidden className={r.met ? "text-leaf-deep" : "text-ink-soft"}>{r.met ? "✓" : "○"}</span>
                  <span className={r.met ? "" : "text-ink-soft"}>{r.label}</span>
                  <span className="ms-auto text-ink-soft">{r.have} / {r.need}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-3 font-mono text-xs text-brand-deep">💎 You&apos;re at the top tier — thank you!</p>
        )}

        <div className="mt-3 border-t-2 border-line pt-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Your benefits</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {TIER_BENEFITS[tier].map((b) => (
              <li key={b} className="border border-line bg-surface-dim px-1.5 py-0.5 font-mono text-[10px] text-ink-soft">
                ✓ {b}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── quick actions ── */}
      <section className="flex flex-wrap gap-2">
        <Link
          href="/admin/creator/recipes/new"
          className="flex min-h-[44px] items-center gap-2 border-2 border-ink bg-brand px-4 font-mono text-xs font-bold uppercase tracking-wider text-surface shadow-hard-sm hover:bg-brand-deep"
        >
          <Plus className="h-4 w-4" aria-hidden /> New recipe
        </Link>
        <Link
          href="/admin/creator/recipes"
          className="flex min-h-[44px] items-center gap-2 border-2 border-ink bg-surface px-4 font-mono text-xs font-bold uppercase tracking-wider shadow-hard-sm hover:bg-surface-dim"
        >
          My recipes
        </Link>
        {handle && (
          <Link
            href={`/creators/${handle}`}
            className="flex min-h-[44px] items-center gap-2 border-2 border-ink bg-surface px-4 font-mono text-xs font-bold uppercase tracking-wider shadow-hard-sm hover:bg-surface-dim"
          >
            View my public profile
          </Link>
        )}
      </section>

      {/* ── recent activity ── */}
      <section aria-label="Recent recipes" className="border-2 border-ink bg-surface shadow-hard">
        <div className="flex items-center justify-between border-b-2 border-ink px-4 py-3">
          <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em]">Recent recipes</h2>
          <span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">newest edits</span>
        </div>
        {recent.length === 0 ? (
          <p className="p-4 font-mono text-xs text-ink-soft">
            You have no recipes yet — start with “New recipe”.
          </p>
        ) : (
          <ul className="divide-y-2 divide-line">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {r.titleFa || r.titleEn || r.slug}
                </span>
                <CreatorStatusBadge recipe={r} />
                <Link
                  href={`/admin/recipes/${r.id}/edit`}
                  className="flex min-h-[36px] items-center border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest shadow-hard-sm hover:bg-surface-dim"
                >
                  Edit
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
