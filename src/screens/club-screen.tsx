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
import { PageHero } from "@/components/layout/page-hero";
import { PageSection, SectionHeader } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Surface } from "@/components/ui/surface";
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
      <PageHero
        breadcrumbs={[{ label: isFa ? ui.title_fa : ui.title_en }]}
        kicker={ui.kicker}
        title={isFa ? ui.title_fa : ui.title_en}
        description={t(ui, "sub")}
        aside={
          <div className="relative">
            <PixelCrumb variant="chef" size={128} title={isFa ? "کرامب سرآشپز" : "CRUMB the chef"} />
            <Badge
              variant="mustard"
              size="sm"
              dir={isFa ? "rtl" : "ltr"}
              aria-hidden
              className={cn(
                "absolute -bottom-2 -start-3 -rotate-6 font-bold shadow-hard-sm",
                isFa ? "font-body text-xs" : "font-pixel text-[10px] leading-normal",
              )}
            >
              {isFa ? "سرآشپز" : "CHEF"}
            </Badge>
          </div>
        }
      >
        <p className={cn("mt-4 flex items-start gap-2 text-ink-soft", isFa ? "body-fa" : "font-mono text-[11px] leading-relaxed")}>
          <span aria-hidden className={cn("h-2 w-2 shrink-0 animate-blink bg-leaf", isFa ? "mt-2.5" : "mt-1.5")} />
          {t(ui, "status_line")}
        </p>
      </PageHero>

      {/* ---------------- benefits ---------------- */}
      <PageSection tone="dim" border="bottom">
        <SectionHeader kicker={ui.benefits_kicker} title={isFa ? ui.benefits_title_fa : ui.benefits_title_en} className="mb-6" />
        <ul className="grid gap-4 sm:grid-cols-2">
          {(["ben1", "ben2", "ben3", "ben4"] as const).map((key, i) => (
            <Surface asChild key={key} variant="raised-sm">
              <li className="flex items-start gap-3 p-4">
                <span
                  dir="ltr"
                  aria-hidden
                  className="mt-0.5 shrink-0 rounded-base border-2 border-border bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-mustard"
                >
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="body-fa text-start">{t(ui, key)}</span>
              </li>
            </Surface>
          ))}
        </ul>
        <Alert className="mt-6 border-dashed bg-cream shadow-none">
          <ShieldCheck className="size-4 text-leaf-deep" aria-hidden />
          <AlertDescription className="text-sm leading-7 text-ink-soft">
            {t(ui, "ben_honest")}
          </AlertDescription>
        </Alert>
      </PageSection>

      {/* ---------------- plans ---------------- */}
      <PageSection id="membership" tone="cream" border="none" reveal className="flex-1">
        <SectionHeader kicker={ui.plans_kicker} title={isFa ? ui.plans_title_fa : ui.plans_title_en} />

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Card className="gap-0 p-6">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-leaf-deep">BYTE · FREE</p>
            <h3 className="mt-2 font-display text-xl font-bold">{isFa ? "بایت" : "BYTE"}</h3>
            <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? "برای کشف دنیای غذا و استفاده از امکانات پایهٔ بایت." : "Discover food culture and use BYTE’s everyday essentials."}</p>
            <ul className="body-fa mt-5 flex-1 space-y-2 border-t-2 border-line pt-4">
              {(isFa
                ? ["محتوای عمومی در شش دنیای بایت", "ابزارهای پایه، تبدیل واحد و محاسبهٔ سروینگ", "علاقه‌مندی، نظر، تایمر و حالت پخت", "فرمول‌های فعلی و محتوای ذخیره‌شدهٔ کاربر"]
                : ["Public content across BYTE’s six worlds", "Core tools, unit conversion and serving math", "Favorites, comments, timers and cook mode", "Existing saved formulas and personal content"]
              ).map((feature) => <li key={feature} className="flex items-start gap-2"><span aria-hidden className="mt-[0.85em] h-1.5 w-1.5 shrink-0 bg-leaf" /><span>{feature}</span></li>)}
            </ul>
            <Button asChild variant="success" className="mt-6 w-full text-ink">
              <Link href="/recipes">{isFa ? "دیدن محتوای رایگان" : "Explore free content"}</Link>
            </Button>
          </Card>
          {(["club", "pro"] as const).map((level) => {
            const tierPlans = uniqueTierPlans(plans, level);
            if (tierPlans.length === 0) return <ComingSoonTier key={`${level}-coming-soon`} level={level} isFa={isFa} />;
            return <PlanTierCard key={level} plans={tierPlans} isFa={isFa} ui={ui} bestValueId={bestValuePlanId(plans)} isMember={isMember} loading={loading} failed={failed} authed={status === "authenticated"} />;
          })}
        </div>

        <Alert className="mt-8 bg-surface-dim shadow-none">
          <AlertDescription className="w-full text-center text-sm leading-7 text-ink-soft">
            {isFa
              ? "قیمت‌ها فرض اولیهٔ آزمون فروش‌اند؛ بعد از ۴ تا ۶ هفته و دست‌کم ۳۰ خرید، با توجه به خرید، استفاده و تمدید بازبینی می‌شوند. فروش LAB و STUDIO تا تکمیل ابزارها و امکانات واقعی، محتوای لازم، قیمت، درگاه و آزمون آمادگی بسته می‌ماند."
              : "Launch prices are an initial sales hypothesis. We will review them after 4–6 weeks and at least 30 purchases. LAB and STUDIO sales remain closed until their actual tools and features, required content, pricing, payment gateway and readiness checks are complete."}
          </AlertDescription>
        </Alert>
      </PageSection>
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
    <Card className="gap-0 bg-surface-dim p-6">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep">{isLab ? "BYTE LAB" : "BYTE STUDIO"}</p>
      <h3 className="mt-2 font-display text-xl font-bold">{isFa ? (isLab ? "آزمایشگاه بایت" : "استودیوی بایت") : (isLab ? "BYTE LAB" : "BYTE STUDIO")}</h3>
      <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa
        ? (isLab ? "ابزارها و امکانات آزمایشگاه پس از تکمیل و بررسی، با اعلام قیمت و زمان عرضه در دسترس قرار می‌گیرند." : "قابلیت‌های تخصصی تولید و مدیریت فرمول پس از تکمیل و تأیید برای عرضه فعال می‌شوند.")
        : (isLab ? "LAB tools and features will open after implementation and review, with pricing and launch timing announced." : "Advanced production and formula-management features will open after implementation and release review.")}</p>
      <p className="mt-5 border-t-2 border-line pt-4 font-mono text-xs font-bold uppercase text-ink-soft">{isFa ? "به‌زودی · فروش بسته است" : "Coming soon · Sales closed"}</p>
    </Card>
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
    <Card className={cn("relative gap-0 p-6", best ? "bg-cream" : "bg-secondary-background")}>
      {best && <Badge variant="mustard" dir={isFa ? "rtl" : "ltr"} className={cn("absolute -top-3 end-4 z-10 rotate-2 px-3 py-1 text-center font-bold leading-5 shadow-hard-sm", isFa ? "font-display text-xs" : "font-mono text-[10px] tracking-wider")}>{isFa ? ui.badge_best_fa : ui.badge_best_en}</Badge>}
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep">{isStudio ? "BYTE STUDIO" : "BYTE LAB"}</p>
      <h3 className="mt-2 font-display text-xl font-bold">{publicPlanName(plan, isFa)}</h3>
      {(isFa ? plan.descriptionFa : plan.descriptionEn) && <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? plan.descriptionFa : plan.descriptionEn}</p>}
      {(isFa ? plan.badgeFa : plan.badgeEn) && <Badge variant="mustard" size="sm" dir={isFa ? "rtl" : "ltr"} className="mt-3 w-fit font-bold">{isFa ? plan.badgeFa : plan.badgeEn}</Badge>}
      <div className="mt-4 grid grid-cols-2 gap-2" role="group" aria-label={isFa ? "دورهٔ عضویت" : "Membership period"}>
        {plans.map((option) => <Button key={option.id} type="button" size="sm" variant={option.id === plan.id ? "mustard" : "outline"} aria-pressed={option.id === plan.id} onClick={() => setSelectedId(option.id)} className="min-h-11 text-[10px] sm:min-h-[38px]">{option.interval === "yearly" ? (isFa ? "۳۶۵ روز" : "365 days") : (isFa ? "۳۰ روز" : "30 days")}</Button>)}
      </div>
      <p dir={isFa ? "rtl" : "ltr"} className="mt-4 font-mono text-2xl font-bold tracking-tight">
        {priceToman === null
          ? (isFa ? "قیمت اعلام نشده" : "Price not announced")
          : <>{priceToman.toLocaleString(isFa ? "fa-IR" : "en-US")}<span className="ms-1.5 text-xs text-ink-soft">{isFa ? "تومان" : "Toman"}</span><span className="ms-1 text-xs font-bold uppercase text-brand-deep">{intervalSuffix(plan.interval, isFa, ui)}</span></>}
      </p>
      <ul className="body-fa mt-5 flex-1 space-y-2 border-t-2 border-line pt-4">{(isFa ? plan.featuresFa : plan.featuresEn).map((feature, i) => <li key={i} className="flex items-start gap-2"><span aria-hidden className="mt-[0.85em] h-1.5 w-1.5 shrink-0 bg-brand" /><span className="text-start">{feature}</span></li>)}</ul>
      <div className="mt-6 border-t-2 border-line pt-4"><PlanCta best={best} isMember={isMember} loading={loading} failed={failed} plan={plan} isFa={isFa} ui={ui} authed={authed} /></div>
    </Card>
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
      <Button asChild variant={best ? "default" : "outline"} className="w-full text-xs">
        <Link href="/login?next=/club">{isFa ? ui.cta_anon_fa : ui.cta_anon_en}</Link>
      </Button>
    );
  }
  if (loading || starting) {
    return (
      <span className="flex items-center justify-center gap-2 rounded-base border-2 border-dashed border-line px-3 py-2 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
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
      <Button
        type="button"
        variant={best ? "default" : "outline"}
        className="w-full text-xs"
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
      </Button>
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
    <Badge
      dir={isFa ? "rtl" : "ltr"}
      size="sm"
      variant={status === "active" ? "solidLeaf" : status === "expired" ? "mustard" : "muted"}
      className="font-bold"
    >
      {labels.statusLabel}
    </Badge>
  );
}
