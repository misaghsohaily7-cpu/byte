import type { Metadata } from "next";
import Link from "next/link";
import { Eye, Inbox, Link2, Lock, Trophy, Users } from "lucide-react";

import { getPanelViewer } from "@/lib/panel-viewer";
import { getUserProfile } from "@/lib/repositories/users";
import { getCreatorAnalytics } from "@/lib/repositories/analytics";
import { isActivityTier, tierRank, TIER_CONFIG, type ActivityTier } from "@/lib/tiers/tier-types";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { AnalyticsChart } from "@/components/analytics/analytics-chart";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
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
    <Surface variant="raised" className="p-4">
      <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
        <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
      </p>
      <p className="mt-1 font-mono text-4xl font-bold leading-none" data-number-locale="latin">{value}</p>
    </Surface>
  );
}

export default async function CreatorAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!viewer.creatorEnabled) {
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
      <AdminPageHeader
        kicker="CREATOR.ANALYTICS"
        title="Analytics"
        subtitle={`your content performance — last ${days} days · no personal data tracked`}
        actions={
          <nav aria-label="Date range" className="flex gap-1.5">
            {RANGES.map((r) => (
              <Button
                key={r}
                asChild
                size="sm"
                variant={r === days ? "ink" : "outline"}
              >
                <Link
                  href={`/admin/creator/analytics?range=${r}`}
                  aria-current={r === days ? "page" : undefined}
                  data-number-locale="latin"
                >
                  {r}d
                </Link>
              </Button>
            ))}
          </nav>
        }
      />

      {/* summary cards */}
      <section aria-label="Summary" className="grid gap-3 sm:grid-cols-2">
        <StatCard icon={Eye} label="Total Views" value={formatCount(stats.totalViews)} />
        <StatCard icon={Users} label="Unique Visitors · per page/day" value={formatCount(stats.uniqueVisitors)} />
      </section>

      {/* chart */}
      <section aria-label="Views over time" className="surface-raised p-4">
        <h2 className="mb-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">Views over time</h2>
        <AnalyticsChart data={stats.viewsByDay.map((d) => ({ date: d.date, views: d.views }))} />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* top recipes */}
        <section aria-label="Top recipes" className="surface-raised">
          <h2 className="flex items-center gap-1.5 border-b-2 border-border px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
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
          <section aria-label="Top referrers" className="surface-raised">
            <h2 className="flex items-center gap-1.5 border-b-2 border-border px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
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
          <section aria-label="Advanced analytics locked" className="flex items-center rounded-base border-2 border-dashed border-border bg-surface-dim p-4 shadow-hard">
            <p className="flex items-center gap-2 font-mono text-xs text-ink-soft">
              <Lock className="size-3.5 shrink-0" aria-hidden />
              <span>
                Referrers breakdown unlocks at <strong className="text-ink">{TIER_CONFIG.gold.label}</strong>.
              </span>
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
