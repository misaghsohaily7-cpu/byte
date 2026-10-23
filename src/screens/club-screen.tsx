"use client";

/**
 * /club — BYTE CLUB landing screen (R5b Phase 4).
 *
 * CTA logic (the honest funnel — there is NO fake checkout):
 *   anonymous          → [ورود / ثبت‌نام] → /login?next=/club
 *   signed-in non-member → [فعال‌سازی عضویت] → /me (manual flow explained)
 *   member             → badge «عضو BYTE CLUB» + plan + expiry
 * Plans come from the DB (server-rendered shell, ISR); membership state
 * is fetched client-side (1 query) so the shell stays cacheable.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Crown, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import type { MembershipView, PlanView } from "@/lib/repositories/members";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { cn } from "@/lib/utils";

function intervalSuffix(interval: string, isFa: boolean, ui: Record<string, string>): string {
  if (interval === "yearly") return isFa ? ui.per_year_fa : ui.per_year_en;
  if (interval === "lifetime") return isFa ? ui.once_fa : ui.once_en;
  return isFa ? ui.per_month_fa : ui.per_month_en;
}

/**
 * Rail F5 — BEST-VALUE plan is COMPUTED, not a hardcoded slug: the plan
 * with the lowest normalized price-per-month wins (lifetime normalizes on
 * 24 months, a common break-even horizon). Ties keep the FIRST plan
 * (stable output), zero/absent prices never win, and an empty list yields
 * no badge at all.
 */
const LIFETIME_NORMALIZATION_MONTHS = 24;

function intervalMonths(interval: string): number {
  if (interval === "yearly") return 12;
  if (interval === "lifetime") return LIFETIME_NORMALIZATION_MONTHS;
  return 1;
}

export function bestValuePlanId(plans: PlanView[]): string {
  const priced = plans.filter((p) => p.priceAmount > 0 && Number.isFinite(p.priceAmount));
  if (priced.length === 0) return "";
  let best = priced[0];
  let bestPerMonth = best.priceAmount / intervalMonths(best.interval);
  for (const p of priced) {
    const perMonth = p.priceAmount / intervalMonths(p.interval);
    if (perMonth < bestPerMonth) {
      best = p;
      bestPerMonth = perMonth;
    }
  }
  return best.id;
}

export function ClubScreen({ plans }: { plans: PlanView[] }) {
  const { t, isFa } = useLanguage();
  const ui = UI.club as Record<string, string>;
  const { status, data: session } = useSession();

  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") return;
    let alive = true;
    setLoading(true);
    void (async () => {
      try {
        const res = await fetch("/api/me/membership", { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { membership: MembershipView | null };
        if (alive) {
          setMembership(data.membership);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [status, session?.user?.id]);

  const isMember = membership?.status === "active";

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: isFa ? ui.title_fa : ui.title_en }]} />

      {/* ---------------- hero ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:py-16">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
              {ui.kicker}
            </p>
            <h1 className="mt-2 font-display text-5xl font-bold leading-tight sm:text-6xl">
              {isFa ? ui.title_fa : ui.title_en}
            </h1>
            <p className="mt-4 max-w-[60ch] text-start text-lg leading-8 text-ink-soft">
              {t(ui, "sub")}
            </p>
            <p className="mt-4 flex items-start gap-2 font-mono text-[11px] leading-relaxed text-ink-soft">
              <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 animate-blink bg-leaf" />
              {t(ui, "status_line")}
            </p>
          </div>
          <div className="flex items-center justify-center md:justify-end">
            <div className="relative">
              <PixelCrumb variant="chef" size={128} title={isFa ? "کرامب سرآشپز" : "CRUMB the chef"} />
              <span
                aria-hidden
                className="absolute -bottom-2 -start-3 -rotate-6 border-2 border-ink bg-mustard px-2 py-0.5 font-pixel text-[10px] leading-none text-ink-on-accent shadow-hard-sm"
              >
                {isFa ? "سرآشپز" : "CHEF"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- benefits ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.benefits_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            {isFa ? ui.benefits_title_fa : ui.benefits_title_en}
          </h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {(["ben1", "ben2", "ben3", "ben4"] as const).map((key, i) => (
              <li
                key={key}
                className="flex items-start gap-3 surface-raised-sm p-4"
              >
                <span
                  dir="ltr"
                  aria-hidden
                  className="mt-0.5 shrink-0 border border-ink bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-mustard"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="body-fa text-start">{t(ui, key)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-start gap-2 border-2 border-dashed border-line bg-cream px-4 py-3 font-mono text-[11px] leading-relaxed text-ink-soft">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-leaf-deep" aria-hidden />
            {t(ui, "ben_honest")}
          </p>
        </div>
      </section>

      {/* ---------------- plans ---------------- */}
      <section id="membership" data-reveal className="flex-1 border-t-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.plans_kicker}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            {isFa ? ui.plans_title_fa : ui.plans_title_en}
          </h2>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {(() => {
              const bestId = bestValuePlanId(plans);
              return plans.map((plan) => {
                // Rail F5 — dynamic best-value badge (computed per price-per-month)
                const best = plan.id === bestId;
                return (
                <article
                  key={plan.id}
                  className={cn(
                    "relative flex flex-col border-2 border-ink p-6 shadow-hard",
                    best ? "bg-cream" : "bg-surface",
                  )}
                >
                  {best && (
                    <span
                      aria-hidden
                      className="absolute -top-3 end-4 rotate-2 border-2 border-ink bg-mustard px-2 py-0.5 font-pixel text-[10px] leading-none text-ink-on-accent shadow-hard-sm"
                    >
                      {isFa ? ui.badge_best_fa : ui.badge_best_en}
                    </span>
                  )}
                  <h3 className="font-display text-xl font-bold">
                    {isFa ? plan.nameFa : plan.nameEn}
                  </h3>
                  <p dir="ltr" className="mt-3 font-mono text-2xl font-bold tracking-tight">
                    {plan.priceAmount.toLocaleString("en-US")}
                    <span className="ms-1.5 text-xs text-ink-soft">{plan.currency}</span>
                    <span className="ms-1 text-xs font-bold uppercase text-brand-deep">
                      {intervalSuffix(plan.interval, isFa, ui)}
                    </span>
                  </p>
                  <ul className="body-fa mt-5 flex-1 space-y-2 border-t-2 border-line pt-4">
                    {(isFa ? plan.featuresFa : plan.featuresEn).map((feature, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span aria-hidden className="mt-[0.85em] h-1.5 w-1.5 shrink-0 bg-brand" />
                        <span className="text-start">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-6 border-t-2 border-line pt-4">
                    <PlanCta
                      best={best}
                      isMember={isMember}
                      loading={loading}
                      failed={failed}
                       isFa={isFa}
                       ui={ui}
                       authed={status === "authenticated"}
                     />
                   </div>
                 </article>
               );
               });
            })()}
          </div>

          {/* manual-activation honesty strip — no fake checkout anywhere */}
          <p className="mt-8 border-2 border-ink bg-surface-dim px-4 py-3 text-center font-mono text-[11px] leading-relaxed text-ink-soft">
            {t(ui, "cta_join_sub")}{" "}
            <Link href="/contact" className="font-bold text-brand-deep underline underline-offset-4">
              {isFa ? ui.contact_fa : ui.contact_en}
            </Link>
          </p>
        </div>
      </section>
    </div>
  );
}

/** The CTA area of a plan card — three honest states + member badge. */
function PlanCta({
  best,
  isMember,
  loading,
  failed,
  isFa,
  ui,
  authed,
}: {
  best: boolean;
  isMember: boolean;
  loading: boolean;
  failed: boolean;
  isFa: boolean;
  ui: Record<string, string>;
  authed: boolean;
}) {
  if (authed && isMember) {
    return (
      <span className="flex items-center gap-2 border-2 border-ink bg-leaf px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-widest text-ink">
        <Crown className="h-3.5 w-3.5" aria-hidden />
        {isFa ? ui.badge_member_fa : ui.badge_member_en}
      </span>
    );
  }
  if (!authed) {
    return (
      <RetroButton
        asChild
        tone={best ? "primary" : "secondary"}
        className="w-full justify-center font-mono text-xs"
      >
        <Link href="/login?next=/club">
          {isFa ? ui.cta_anon_fa : ui.cta_anon_en}
        </Link>
      </RetroButton>
    );
  }
  if (loading) {
    return (
      <span className="flex items-center justify-center gap-2 border-2 border-dashed border-line px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
        <span aria-hidden className="h-2 w-2 animate-blink bg-brand" />
        {isFa ? ui.loading_fa : ui.loading_en}
      </span>
    );
  }
  return (
    <div>
      <RetroButton
        asChild
        tone={best ? "primary" : "secondary"}
        className="w-full justify-center font-mono text-xs"
      >
        <Link href="/me">{isFa ? ui.cta_join_fa : ui.cta_join_en}</Link>
      </RetroButton>
      {failed && (
        <p className="mt-2 font-mono text-[10px] font-bold text-brand">
          {isFa
            ? (UI.me as Record<string, string>).club_err_fa
            : (UI.me as Record<string, string>).club_err_en}
        </p>
      )}
    </div>
  );
}

/** Shared labels for the /me card + club badge rows (kept colocated). */
export function membershipMetaLabels(membership: MembershipView, isFa: boolean) {
  const ui = UI.club as Record<string, string>;
  const statusKey =
    membership.status === "active"
      ? "status_active"
      : membership.status === "expired"
        ? "status_expired"
        : "status_cancelled";
  return {
    planName: isFa ? membership.planNameFa : membership.planNameEn,
    statusLabel: ui[`${statusKey}_${isFa ? "fa" : "en"}`] ?? membership.status,
    expiryLabel: isFa ? ui.expiry_label_fa : ui.expiry_label_en,
    lifetimeLabel: isFa ? ui.lifetime_fa : ui.lifetime_en,
    daysLabel: isFa ? ui.days_left_fa : ui.days_left_en,
    startedLabel: isFa ? ui.member_since_fa : ui.member_since_en,
  };
}

export function MembershipStatusChip({ status, isFa }: { status: MembershipView["status"]; isFa: boolean }) {
  const labels = membershipMetaLabels(
    { planSlug: "", planNameFa: "", planNameEn: "", source: "", startedAt: "", expiresAt: null, status },
    isFa,
  );
  return (
    <span
      dir="ltr"
      className={cn(
        "border border-ink px-1.5 py-0.5 font-pixel text-[8px] leading-none",
        status === "active" && "bg-leaf-deep text-surface",
        status === "expired" && "bg-mustard text-ink-on-accent",
        status === "cancelled" && "bg-surface-dim text-ink-soft",
      )}
    >
      {labels.statusLabel}
    </span>
  );
}
