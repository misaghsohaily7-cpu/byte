import type { Metadata } from "next";
import Link from "next/link";
import { Gift, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";

import { getPanelViewer } from "@/lib/panel-viewer";
import { getInfluencerReferrals } from "@/lib/repositories/referrals";
import { AdminForbidden } from "@/components/retro/admin-forbidden";
import { TIER_LABEL, TIER_THRESHOLDS } from "@/lib/referral/referral-tiers";
import { CopyLink } from "./copy-link";
import { ReferralList } from "./referral-list";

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
  if (!viewer.creatorEnabled) {
    return <AdminForbidden page="/admin/creator/referrals" role={viewer.role} />;
  }

  const data = await getInfluencerReferrals(viewer.userId);

  if (!data.inviteCode) {
    return (
      <div className="mx-auto max-w-xl space-y-4" dir="ltr">
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Referrals</h1>
        <div className="rounded-base border-2 border-mustard bg-mustard/10 p-5 shadow-shadow">
          <p className="flex items-center gap-2 font-mono text-sm text-crust">
            <Gift className="size-4 shrink-0 text-brand-deep" aria-hidden />
            <span>Referrals unlock once your account is <strong>verified</strong>.</span>
          </p>
          <Button asChild variant="default" className="mt-3">
            <Link href="/admin/creator/profile/verify">Get verified →</Link>
          </Button>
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
      <section className="space-y-3 surface-raised p-4">
        <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          <Gift className="size-3.5 text-brand-deep" aria-hidden /> Your referrer link
        </p>
        <CopyLink url={inviteUrl} />
      </section>

      {/* stats */}
      <section aria-label="Referral stats" className="grid grid-cols-3 gap-3">
        <div className="surface-raised p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Invites</p>
          <p className="mt-1 font-mono text-3xl font-bold">{String(data.totalInvites).padStart(2, "0")}</p>
        </div>
        <div className="surface-raised p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Successful</p>
          <p className="mt-1 font-mono text-3xl font-bold text-leaf-deep">{String(data.successfulInvites).padStart(2, "0")}</p>
        </div>
        <div className="surface-raised p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">Pending</p>
          <p className="mt-1 font-mono text-3xl font-bold text-crust">{String(data.pendingInvites).padStart(2, "0")}</p>
        </div>
      </section>

      {/* rewards */}
      <section className="surface-raised">
        <h2 className="flex items-center gap-2 border-b-2 border-border px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          <Trophy className="size-4 text-brand-deep" aria-hidden /> Your rewards — {tierLabel}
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
      <section className="surface-raised">
        <h2 className="flex items-center gap-2 border-b-2 border-border px-4 py-3 font-mono text-xs font-bold uppercase tracking-[0.2em]">
          <Users className="size-4 text-brand-deep" aria-hidden /> People you&apos;ve invited
        </h2>
        <ReferralList referrals={data.referrals} />
      </section>
    </div>
  );
}
