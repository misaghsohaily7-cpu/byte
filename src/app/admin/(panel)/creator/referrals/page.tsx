import type { Metadata } from "next";
import Link from "next/link";

import { getPanelViewer } from "@/lib/panel-viewer";
import { isInfluencerRole } from "@/lib/repositories/users";
import { getInfluencerReferrals } from "@/lib/repositories/referrals";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { TIER_LABEL, TIER_THRESHOLDS } from "@/lib/referral/referral-tiers";
import { CopyLink } from "./copy-link";

/**
 * /admin/creator/referrals (I7) — the influencer's invite link, stats,
 * tier rewards and the list of people they invited. INVITE codes are only
 * issued to VERIFIED influencers (anti-abuse).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Referrals — BYTE",
  robots: { index: false, follow: false },
};

const SITE_URL = "https://byte.food";

const TIER_ROWS = [
  { tier: "community_builder" as const, need: TIER_THRESHOLDS.community_builder },
  { tier: "top_creator" as const, need: TIER_THRESHOLDS.top_creator },
  { tier: "platform_ambassador" as const, need: TIER_THRESHOLDS.platform_ambassador },
];

export default async function CreatorReferralsPage() {
  const viewer = await getPanelViewer();
  if (!viewer) return null;
  if (!isInfluencerRole(viewer.role)) {
    return <AdminForbidden page="/admin/creator/referrals" role={viewer.role} />;
  }

  const data = await getInfluencerReferrals(viewer.userId);

  if (!data.inviteCode) {
    return (
      <div className="mx-auto max-w-xl space-y-4" dir="ltr">
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Referrals</h1>
        <div className="border-2 border-mustard bg-mustard/10 p-5 shadow-hard">
          <p className="font-mono text-sm text-crust">
            🎁 Referrals unlock once your account is <strong>verified</strong>.
          </p>
          <Link
            href="/admin/creator/profile/verify"
            className="mt-3 inline-flex min-h-[44px] items-center border-2 border-ink bg-brand px-4 font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
          >
            Get verified →
          </Link>
        </div>
      </div>
    );
  }

  const inviteUrl = `${SITE_URL}/join?ref=${data.inviteCode}`;
  const tierLabel = TIER_LABEL[data.tier] || "No tier yet";

  return (
    <div className="space-y-6" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Referrals</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          invite fellow creators · {data.successfulInvites} successful
        </p>
      </div>

      {/* invite link */}
      <section className="space-y-3 border-2 border-ink bg-surface p-4 shadow-hard">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          🎁 Your referrer link
        </p>
        <CopyLink url={inviteUrl} />
      </section>

      {/* stats */}
      <section aria-label="Referral stats" className="grid grid-cols-3 gap-3">
        <div className="border-2 border-ink bg-surface p-4 shadow-hard">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Invites</p>
          <p className="mt-1 font-mono text-3xl font-bold">{String(data.totalInvites).padStart(2, "0")}</p>
        </div>
        <div className="border-2 border-ink bg-surface p-4 shadow-hard">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Successful</p>
          <p className="mt-1 font-mono text-3xl font-bold text-leaf-deep">{String(data.successfulInvites).padStart(2, "0")}</p>
        </div>
        <div className="border-2 border-ink bg-surface p-4 shadow-hard">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Pending</p>
          <p className="mt-1 font-mono text-3xl font-bold text-crust">{String(data.pendingInvites).padStart(2, "0")}</p>
        </div>
      </section>

      {/* rewards */}
      <section className="border-2 border-ink bg-surface shadow-hard">
        <h2 className="border-b-2 border-ink px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          🏆 Your rewards — {tierLabel}
        </h2>
        <ul className="divide-y-2 divide-line">
          {TIER_ROWS.map((t) => {
            const earned = data.successfulInvites >= t.need;
            return (
              <li key={t.tier} className="flex items-center gap-2 px-4 py-2.5 font-mono text-sm">
                <span aria-hidden className={earned ? "text-leaf-deep" : "text-ink-soft"}>
                  {earned ? "✓" : "○"}
                </span>
                <span className={earned ? "font-bold" : "text-ink-soft"}>
                  {TIER_LABEL[t.tier]} ({t.need}+ invites)
                </span>
              </li>
            );
          })}
        </ul>
        <p className="border-t-2 border-line px-4 py-3 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
          Successful = your friend signs up AND their first recipe is approved.
        </p>
      </section>

      {/* invited people */}
      <section className="border-2 border-ink bg-surface shadow-hard">
        <h2 className="border-b-2 border-ink px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          👥 People you&apos;ve invited
        </h2>
        {data.referrals.length === 0 ? (
          <p className="p-4 font-mono text-xs text-ink-soft">No referrals yet — share your link!</p>
        ) : (
          <ul className="divide-y-2 divide-line">
            {data.referrals.map((r) => (
              <li key={r.user.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <span dir="rtl" className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {r.user.name ?? (r.user.instagramHandle ? `@${r.user.instagramHandle}` : "Creator")}
                </span>
                <span className="font-mono text-[10px] text-ink-soft">
                  joined {r.joinedAt ? r.joinedAt.slice(0, 10) : "—"}
                </span>
                <span
                  className={
                    r.status === "successful"
                      ? "border-2 border-leaf-deep bg-leaf/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-leaf-deep"
                      : "border-2 border-mustard bg-mustard/15 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-crust"
                  }
                >
                  {r.status === "successful" ? "✓ approved" : "⏳ pending"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
