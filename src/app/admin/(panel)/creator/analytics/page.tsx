import type { Metadata } from "next";
import Link from "next/link";
import { Eye, Inbox, Link2, Trophy, Users } from "lucide-react";

import { getPanelViewer } from "@/lib/panel-viewer";
import { getUserProfile, isInfluencerRole } from "@/lib/repositories/users";
import { getCreatorAnalytics } from "@/lib/repositories/analytics";
import { isActivityTier, tierRank, TIER_CONFIG, type ActivityTier } from "@/lib/tiers/tier-types";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { AnalyticsChart } from "@/components/analytics/analytics-chart";
import { formatCount } from "@/lib/creator-format";

/**
 * /admin/creator/analytics (I4) — the influencer's private analytics.
 * INFLUENCER-only (a non-influencer sees the retro 403). Reads live from the
 * PageView/PageViewDaily tables for the signed-in creator only.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Analytics — BYTE",
  robots: { index: false, follow: false },
};

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="border-2 border-ink bg-surface p-4 shadow-hard">
      <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </p>
      <p className="mt-1 font-mono text-4xl font-bold leading-none">{value}</p>
    </div>
  );
}

export default async function CreatorAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!isInfluencerRole(viewer.role)) {
    return <AdminForbidden page="/admin/creator/analytics" role={viewer.role} />;
  }

  const sp = await searchParams;
  const profile = await getUserProfile(viewer.userId);
  const tier: ActivityTier = isActivityTier(profile?.activityTier) ? profile.activityTier : "bronze";
  const rank = tierRank(tier);
  /* I8 benefits: Silver+ → 90-day window by default; Gold+ → referrers breakdown */
  const defaultDays = rank >= 1 ? 90 : 30;
  const showAdvanced = rank >= 2;

  const raw = Array.isArray(sp.range) ? sp.range[0] : sp.range;
  const parsed = Number(raw);
  const days: Range = (RANGES as readonly number[]).includes(parsed) ? (parsed as Range) : (defaultDays as Range);

  const stats = await getCreatorAnalytics(viewer.userId, days);

  return (
    <div className="space-y-6" dir="ltr">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Analytics</h1>
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
            your content performance — last {days} days · no personal data tracked
          </p>
        </div>
        <nav aria-label="Date range" className="flex gap-1">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin/creator/analytics?range=${r}`}
              aria-current={r === days ? "page" : undefined}
              className={
                r === days
                  ? "flex min-h-[36px] items-center border-2 border-ink bg-ink px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-cream"
                  : "flex min-h-[36px] items-center border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-surface-dim"
              }
            >
              {r}d
            </Link>
          ))}
        </nav>
      </div>

      {/* summary cards */}
      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2">
        <StatCard icon={Eye} label="Total Views" value={formatCount(stats.totalViews)} />
        <StatCard icon={Users} label="Unique Visitors" value={formatCount(stats.uniqueVisitors)} />
      </section>

      {/* chart */}
      <section aria-label="Views over time" className="border-2 border-ink bg-surface p-4 shadow-hard">
        <h2 className="mb-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">Views over time</h2>
        <AnalyticsChart data={stats.viewsByDay.map((d) => ({ date: d.date, views: d.views }))} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* top recipes */}
        <section aria-label="Top recipes" className="border-2 border-ink bg-surface shadow-hard">
          <h2 className="flex items-center gap-1.5 border-b-2 border-ink px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
            <Trophy className="h-3.5 w-3.5" aria-hidden /> Top recipes
          </h2>
          {stats.topRecipes.length === 0 ? (
            <p className="p-4 font-mono text-xs text-ink-soft">No views yet.</p>
          ) : (
            <ol className="divide-y-2 divide-line">
              {stats.topRecipes.map((r, i) => (
                <li key={r.recipeId} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-5 shrink-0 font-mono text-xs font-bold text-ink-soft">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">
                    {r.title}
                  </span>
                  <span className="shrink-0 font-mono text-xs font-bold">{formatCount(r.views)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* top referrers — I8 advanced (Gold+) */}
        {showAdvanced ? (
          <section aria-label="Top referrers" className="border-2 border-ink bg-surface shadow-hard">
            <h2 className="flex items-center gap-1.5 border-b-2 border-ink px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
              <Link2 className="h-3.5 w-3.5" aria-hidden /> Top referrers · advanced
            </h2>
            {stats.topReferrers.length === 0 ? (
              <p className="p-4 font-mono text-xs text-ink-soft">No referrers yet.</p>
            ) : (
              <ol className="divide-y-2 divide-line">
                {stats.topReferrers.map((r, i) => (
                  <li key={r.domain} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="w-5 shrink-0 font-mono text-xs font-bold text-ink-soft">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono text-sm">{r.domain}</span>
                    <span className="shrink-0 font-mono text-xs font-bold">{formatCount(r.count)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ) : (
          <section aria-label="Advanced analytics locked" className="flex items-center border-2 border-dashed border-line bg-surface-dim p-4 shadow-hard">
            <p className="font-mono text-xs text-ink-soft">
              🔒 Referrers breakdown unlocks at <strong className="text-ink">{TIER_CONFIG.gold.label}</strong>.
            </p>
          </section>
        )}
      </div>

      <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
        <Inbox className="h-3.5 w-3.5" aria-hidden />
        privacy: aggregate counts only — no IP addresses, no cookies, no personal data
      </p>
    </div>
  );
}
