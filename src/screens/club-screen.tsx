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
  const priced = plans.filter((plan) => plan.canPurchase && displayPriceToman(plan) !== null);
  if (priced.length === 0) return "";
  let best = priced[0];
  let bestPerMonth = displayPriceToman(best)! / intervalMonths(best.interval);
  for (const plan of priced) {
    const priceToman = displayPriceToman(plan);
    if (priceToman === null) continue;
    const perMonth = priceToman / intervalMonths(plan.interval);
    if (perMonth < bestPerMonth) {
      best = plan;
      bestPerMonth = perMonth;
    }
  }
  return best.id;
}

function uniqueTierPlans(plans: PlanView[], level: "club" | "pro"): PlanView[] {
  const order = (interval: string) => interval === "monthly" ? 0 : interval === "yearly" ? 1 : 2;
  const candidates = plans
    .filter((plan) => plan.accessLevel === level)
    .sort((a, b) => {
      if (Boolean(a.canPurchase) !== Boolean(b.canPurchase)) return a.canPurchase ? -1 : 1;
      const aKnownPrice = displayPriceToman(a) !== null;
      const bKnownPrice = displayPriceToman(b) !== null;
      if (aKnownPrice !== bKnownPrice) return aKnownPrice ? -1 : 1;
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      if (a.currency === b.currency && a.priceAmount !== b.priceAmount) return a.priceAmount - b.priceAmount;
      if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
      return a.id.localeCompare(b.id);
    });
  const byInterval = new Map<string, PlanView>();
  for (const plan of candidates) if (!byInterval.has(plan.interval)) byInterval.set(plan.interval, plan);
  return [...byInterval.values()].sort((a, b) => order(a.interval) - order(b.interval) || a.sortOrder - b.sortOrder);
}

export function ClubScreen({ plans }: { plans: PlanView[] }) {
  const { t, isFa } = useLanguage();
  const ui = UI.club as Record<string, string>;
  const { status, data: session } = useSession();

  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void fetch("/api/club/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "offer_view" }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (status !== "authenticated") return;
    let alive = true;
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
          <p className="mt-6 flex items-start gap-2 border-2 border-dashed border-line bg-cream px-4 py-3 text-sm leading-7 text-ink-soft">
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

          <div className="mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            <article className="flex flex-col border-2 border-ink bg-surface p-6 shadow-hard">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-leaf-deep">BYTE · FREE</p>
              <h3 className="mt-2 font-display text-xl font-bold">{isFa ? "بایت" : "BYTE"}</h3>
              <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? "برای کشف دنیای غذا و استفاده از امکانات پایهٔ بایت." : "Discover food culture and use BYTE’s everyday essentials."}</p>
              <ul className="body-fa mt-5 flex-1 space-y-2 border-t-2 border-line pt-4">
                {(isFa
                  ? ["محتوای عمومی در شش دنیای بایت", "ابزارهای پایه، تبدیل واحد و محاسبهٔ سروینگ", "علاقه‌مندی، نظر، تایمر و حالت پخت", "فرمول‌های فعلی و محتوای ذخیره‌شدهٔ کاربر"]
                  : ["Public content across BYTE’s six worlds", "Core tools, unit conversion and serving math", "Favorites, comments, timers and cook mode", "Existing saved formulas and personal content"]
                ).map((feature) => <li key={feature} className="flex items-start gap-2"><span aria-hidden className="mt-[0.85em] h-1.5 w-1.5 shrink-0 bg-leaf" /><span>{feature}</span></li>)}
              </ul>
              <Link href="/recipes" className="pressable mt-6 inline-flex min-h-11 items-center justify-center border-2 border-ink bg-leaf px-4 py-2 text-center font-bold text-ink">{isFa ? "دیدن محتوای رایگان" : "Explore free content"}</Link>
            </article>
            {(["club", "pro"] as const).map((level) => {
              const tierPlans = uniqueTierPlans(plans, level);
              if (!tierPlans.some((plan) => plan.canPurchase)) return <ComingSoonTier key={`${level}-coming-soon`} level={level} isFa={isFa} />;
              return <PlanTierCard key={level} plans={tierPlans.filter((plan) => plan.canPurchase)} isFa={isFa} ui={ui} bestValueId={bestValuePlanId(plans)} isMember={isMember} loading={loading} failed={failed} authed={status === "authenticated"} />;
            })}
          </div>

          <p className="mt-8 border-2 border-line bg-surface-dim px-4 py-3 text-center text-sm leading-7 text-ink-soft">
            {isFa
              ? "قیمت‌ها فرض اولیهٔ آزمون فروش‌اند؛ بعد از ۴ تا ۶ هفته و دست‌کم ۳۰ خرید، با توجه به خرید، استفاده و تمدید بازبینی می‌شوند. فروش LAB و STUDIO تا تکمیل ابزارها و امکانات واقعی، محتوای لازم، قیمت، درگاه و آزمون آمادگی بسته می‌ماند."
              : "Launch prices are an initial sales hypothesis. We will review them after 4–6 weeks and at least 30 purchases. LAB and STUDIO sales remain closed until their actual tools and features, required content, pricing, payment gateway and readiness checks are complete."}
          </p>
        </div>
      </section>
    </div>
  );
}

function publicPlanName(plan: PlanView, isFa: boolean): string {
  const raw = (isFa ? plan.nameFa : plan.nameEn).trim();
  const normalized = raw.toLowerCase().replace(/[\u200c\u200d]/g, "").replace(/\s+/g, " ").split(/[·|]/, 1)[0].trim();
  const compact = normalized.replace(/\s+/g, "");
  if (plan.accessLevel === "club" && (!raw || ["byteclub", "club", "بایتکلاب", "بایتباشگاه"].includes(compact))) {
    return isFa ? "آزمایشگاه بایت" : "BYTE LAB";
  }
  if (plan.accessLevel === "pro" && (!raw || ["bytepro", "pro", "بایتپرو", "بایتحرفه‌ای", "بایتحرفهای"].includes(compact))) {
    return isFa ? "استودیوی بایت" : "BYTE STUDIO";
  }
  return raw;
}

function ComingSoonTier({ level, isFa }: { level: "club" | "pro"; isFa: boolean }) {
  const isLab = level === "club";
  return (
    <article className="flex flex-col border-2 border-ink bg-surface-dim p-6 shadow-hard">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep">{isLab ? "BYTE LAB" : "BYTE STUDIO"}</p>
      <h3 className="mt-2 font-display text-xl font-bold">{isFa ? (isLab ? "آزمایشگاه بایت" : "استودیوی بایت") : (isLab ? "BYTE LAB" : "BYTE STUDIO")}</h3>
      <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa
        ? (isLab ? "ابزارها و امکانات آزمایشگاه پس از تکمیل و بررسی، با اعلام قیمت و زمان عرضه در دسترس قرار می‌گیرند." : "قابلیت‌های تخصصی تولید و مدیریت فرمول پس از تکمیل و تأیید برای عرضه فعال می‌شوند.")
        : (isLab ? "LAB tools and features will open after implementation and review, with pricing and launch timing announced." : "Advanced production and formula-management features will open after implementation and release review.")}</p>
      <p className="mt-5 border-t-2 border-line pt-4 font-mono text-xs font-bold uppercase text-ink-soft">{isFa ? "به‌زودی · فروش بسته است" : "Coming soon · Sales closed"}</p>
    </article>
  );
}

function PlanTierCard({ plans, isFa, ui, bestValueId, isMember, loading, failed, authed }: {
  plans: PlanView[];
  isFa: boolean;
  ui: Record<string, string>;
  bestValueId: string;
  isMember: boolean;
  loading: boolean;
  failed: boolean;
  authed: boolean;
}) {
  const preferred = plans.find((plan) => plan.interval === "monthly") ?? plans[0];
  const [selectedId, setSelectedId] = useState(preferred.id);
  const plan = plans.find((item) => item.id === selectedId) ?? preferred;
  const priceToman = displayPriceToman(plan);
  const best = plan.id === bestValueId;
  const isStudio = plan.accessLevel === "pro";
  return (
    <article className={cn("relative flex flex-col border-2 border-ink p-6 shadow-hard", best ? "bg-cream" : "bg-surface")}>
      {best && <span dir={isFa ? "rtl" : "ltr"} className={cn("absolute -top-3 end-4 z-10 rotate-2 whitespace-nowrap border-2 border-ink bg-mustard px-3 py-1 text-center font-bold leading-5 text-ink-on-accent shadow-hard-sm", isFa ? "font-display text-xs" : "font-mono text-[10px] tracking-wider")}>{isFa ? ui.badge_best_fa : ui.badge_best_en}</span>}
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep">{isStudio ? "BYTE STUDIO" : "BYTE LAB"}</p>
      <h3 className="mt-2 font-display text-xl font-bold">{publicPlanName(plan, isFa)}</h3>
      {(isFa ? plan.descriptionFa : plan.descriptionEn) && <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? plan.descriptionFa : plan.descriptionEn}</p>}
      {(isFa ? plan.badgeFa : plan.badgeEn) && <p className="mt-3 w-fit border-2 border-ink bg-mustard px-2 py-1 font-mono text-[9px] font-bold uppercase text-ink-on-accent">{isFa ? plan.badgeFa : plan.badgeEn}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label={isFa ? "دورهٔ عضویت" : "Membership period"}>
        {plans.map((option) => <button key={option.id} type="button" aria-pressed={option.id === plan.id} onClick={() => setSelectedId(option.id)} className={cn("pressable min-h-10 border-2 border-ink px-2 py-2 font-mono text-[10px] font-bold", option.id === plan.id ? "bg-mustard text-ink-on-accent shadow-hard-xs" : "bg-surface text-ink")}>{option.interval === "yearly" ? (isFa ? "۳۶۵ روز" : "365 days") : (isFa ? "۳۰ روز" : "30 days")}</button>)}
      </div>
      <p dir={isFa ? "rtl" : "ltr"} className="mt-4 font-mono text-2xl font-bold tracking-tight">
        {priceToman === null
          ? (isFa ? "قیمت اعلام نشده" : "Price not announced")
          : <>{priceToman.toLocaleString(isFa ? "fa-IR" : "en-US")}<span className="ms-1.5 text-xs text-ink-soft">{isFa ? "تومان" : "Toman"}</span><span className="ms-1 text-xs font-bold uppercase text-brand-deep">{intervalSuffix(plan.interval, isFa, ui)}</span></>}
      </p>
      <ul className="body-fa mt-5 flex-1 space-y-2 border-t-2 border-line pt-4">{(isFa ? plan.featuresFa : plan.featuresEn).map((feature, i) => <li key={i} className="flex items-start gap-2"><span aria-hidden className="mt-[0.85em] h-1.5 w-1.5 shrink-0 bg-brand" /><span className="text-start">{feature}</span></li>)}</ul>
      <div className="mt-6 border-t-2 border-line pt-4"><PlanCta best={best} isMember={isMember} loading={loading} failed={failed} plan={plan} isFa={isFa} ui={ui} authed={authed} /></div>
    </article>
  );
}

/** Catalog CTA — checkout accepts a plan id; the server owns price and duration. */
function PlanCta({
  best,
  isMember,
  loading,
  failed,
  plan,
  isFa,
  ui,
  authed,
}: {
  best: boolean;
  isMember: boolean;
  loading: boolean;
  failed: boolean;
  plan: PlanView;
  isFa: boolean;
  ui: Record<string, string>;
  authed: boolean;
}) {
  const [starting, setStarting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  if (!plan.canPurchase) {
    const closedText = plan.saleBlockReason === "sales_closed_by_admin"
      ? (isFa ? "فروش فعلاً توسط مدیر بسته است." : "Sales are currently closed by the administrator.")
      : plan.saleBlockReason === "plan_hidden_by_admin"
        ? (isFa ? "این دوره فعلاً برای فروش فهرست نشده است." : "This billing period is currently not listed for sale.")
      : plan.saleBlockReason === "gateway_not_configured"
        ? (isFa ? "فروش پس از آماده‌شدن درگاه پرداخت فعال می‌شود." : "Sales open when payment setup is ready.")
        : (isFa ? "این سطح پس از تکمیل شرایط عرضه فعال می‌شود." : "This tier opens after its launch requirements are met.");
    return <div className="border-2 border-dashed border-line bg-surface-dim p-3 text-center"><span className="block font-mono text-[10px] font-bold uppercase text-ink-soft">{isFa ? "به‌زودی" : "Coming soon"}</span><p className="mt-1 text-xs leading-5 text-ink-soft">{closedText}</p></div>;
  }
  if (!authed) {
    return (
      <RetroButton asChild tone={best ? "primary" : "secondary"} className="w-full justify-center font-mono text-xs">
        <Link href="/login?next=/club">{isFa ? ui.cta_anon_fa : ui.cta_anon_en}</Link>
      </RetroButton>
    );
  }
  if (loading || starting) {
    return (
      <span className="flex items-center justify-center gap-2 border-2 border-dashed border-line px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
        <span aria-hidden className="h-2 w-2 animate-blink bg-brand" />
        {starting ? (isFa ? "در حال انتقال به درگاه…" : "Opening checkout…") : (isFa ? ui.loading_fa : ui.loading_en)}
      </span>
    );
  }
  return (
    <div>
      {isMember && (
        <p className="mb-3 flex items-center gap-2 font-mono text-[10px] font-bold text-leaf-deep">
          <Crown className="h-3.5 w-3.5" aria-hidden />
          {isFa ? ui.badge_member_fa : ui.badge_member_en}
        </p>
      )}
      <RetroButton
        type="button"
        tone={best ? "primary" : "secondary"}
        className="w-full justify-center font-mono text-xs"
        disabled={!plan.canPurchase || starting}
        onClick={async () => {
          setStarting(true);
          setCheckoutError("");
          try {
            const response = await fetch("/api/payments", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ planId: plan.id }),
            });
            const payload = await response.json().catch(() => ({})) as { redirectUrl?: string; error?: string; orderRef?: string };
            if (payload.error === "payment_status_unknown") {
              setCheckoutError(isFa
                ? `پاسخ درگاه نامشخص است؛ فعلاً دوباره پرداخت نکنید. شماره پیگیری: ${payload.orderRef ?? "نامشخص"}`
                : `Gateway status is unknown; please do not retry yet. Reference: ${payload.orderRef ?? "unavailable"}`);
              return;
            }
            if (!response.ok || !payload.redirectUrl) throw new Error(payload.error ?? String(response.status));
            window.location.assign(payload.redirectUrl);
          } catch (error) {
            const code = error instanceof Error ? error.message : "checkout_failed";
            setCheckoutError(code === "payment_unavailable"
              ? (isFa ? "پرداخت آنلاین هنوز فعال نشده است." : "Online checkout is not enabled yet.")
              : (isFa ? "شروع پرداخت انجام نشد؛ دوباره تلاش کنید." : "Could not start checkout. Please retry."));
          } finally {
            setStarting(false);
          }
        }}
      >
        {isMember
          ? (isFa ? "تمدید یا تغییر پلن" : "Renew or change plan")
          : (isFa ? ui.cta_join_fa : ui.cta_join_en)}
      </RetroButton>
      {(failed || checkoutError) && <p className="mt-2 font-mono text-[10px] font-bold text-brand">{checkoutError || (isFa ? "وضعیت عضویت دریافت نشد." : "Membership status could not load.")}</p>}
    </div>
  );
}

function displayPriceToman(plan: PlanView): number | null {
  if (!Number.isSafeInteger(plan.priceAmount) || plan.priceAmount <= 0) return null;
  if (plan.currency === "IRT" || plan.currency === "TOMAN") return plan.priceAmount;
  if (plan.currency === "IRR") return Math.round(plan.priceAmount / 10);
  return null;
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
    { planSlug: "", planNameFa: "", planNameEn: "", accessLevel: "public", source: "", startedAt: "", expiresAt: null, daysLeft: null, status },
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
