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

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { Check, ChefHat, ClipboardCheck, Copy, Crown, Flame, Gift, Minus, ShieldCheck, Sparkles, Store, Tag } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { DEFAULT_CLUB_EXPERIENCE, type ClubExperienceConfig } from "@/lib/club-experience";
import {
  EMPTY_KITCHEN_ACTIVITY,
  KITCHEN_ACTIVITY_EVENT,
  computeKitchenMilestones,
  loadKitchenActivity,
  type KitchenActivityState,
} from "@/lib/kitchen-activity";
import type { MembershipView, PlanView } from "@/lib/repositories/members";
import { formatToman } from "@/lib/cart-math";
import { toPersianDigits } from "@/lib/design/numbers";
import { PageHero } from "@/components/layout/page-hero";
import { PageSection, SectionHeader } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  const priced = plans.filter((plan) => plan.canPurchase !== false && displayPriceToman(plan) !== null);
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

export function formatClubFromSlug(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!/^[a-z0-9][a-z0-9/_-]{0,120}$/i.test(trimmed)) return null;
  return trimmed;
}

export function computeYearlySavingsPercent(plans: PlanView[]): number | null {
  const monthly = plans.find((p) => p.interval === "monthly" && displayPriceToman(p) !== null);
  const yearly = plans.find((p) => p.interval === "yearly" && displayPriceToman(p) !== null);
  if (!monthly || !yearly) return null;
  const monthlyPrice = displayPriceToman(monthly);
  const yearlyPrice = displayPriceToman(yearly);
  if (!monthlyPrice || !yearlyPrice || monthlyPrice <= 0) return null;
  const yearlyPerMonth = yearlyPrice / 12;
  const pct = Math.round((1 - yearlyPerMonth / monthlyPrice) * 100);
  return pct >= 5 && pct < 90 ? pct : null;
}

function ClubFromBanner({
  initialFromSlug,
  isFa,
}: {
  initialFromSlug?: string | null;
  isFa: boolean;
}) {
  const searchParams = useSearchParams();
  const slug = formatClubFromSlug(searchParams.get("from") ?? initialFromSlug);
  if (!slug) return null;

  return (
    <div className="mb-6">
      <Surface variant="flat" className="flex flex-wrap items-center justify-between gap-3 bg-surface p-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-base border border-border bg-mustard text-ink-on-accent">
            <Sparkles className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="font-body text-sm font-bold text-ink">
              {isFa
                ? "برای باز کردن دسترسی کامل به محتوای انتخاب‌شده، سطح مناسب را انتخاب کنید."
                : "Choose the matching tier to unlock full access to the selected content."}
            </p>
            <p className="truncate font-mono text-[11px] text-ink-soft" dir="ltr">
              {slug}
            </p>
          </div>
        </div>
        <Button asChild size="xs" variant="outline" className="font-body text-xs font-bold">
          <a href="#membership">{isFa ? "مشاهده پلن‌ها" : "Jump to plans"}</a>
        </Button>
      </Surface>
    </div>
  );
}

const COMPARISON_ROWS = [
  {
    fa: "دستورها و مقاله‌های عمومی در ۶ بخش",
    en: "Public recipes & articles across 6 sections",
    free: "check" as const,
    lab: "check" as const,
    studio: "check" as const,
  },
  {
    fa: "تایمرهای پخت، حالت اجرا و لیست خرید هوشمند",
    en: "Cook timers, execution mode & smart shopping list",
    free: "check" as const,
    lab: "check" as const,
    studio: "check" as const,
  },
  {
    fa: "ابزارهای پایه (تبدیل واحد، محاسبهٔ پرس، تایمر دم‌آوری)",
    en: "Core utilities (unit converter, servings, brew timer)",
    free: "check" as const,
    lab: "check" as const,
    studio: "check" as const,
  },
  {
    fa: "نکات تخصصی سرآشپز، یادداشت‌های حرفه‌ای و عیب‌یابی",
    en: "Chef pro tips, technical notes & troubleshooting guides",
    free: "minus" as const,
    lab: "check" as const,
    studio: "check" as const,
  },
  {
    fa: "محاسبه‌گرهای پیشرفته خمیر، رطوبت، فرمول و تغذیه",
    en: "Advanced dough, hydration, formula & nutrition calculators",
    free: "basic" as const,
    lab: "check" as const,
    studio: "check" as const,
  },
  {
    fa: "ذخیره فرمول‌های شخصی و دسترسی به مجموعه‌های تخصصی",
    en: "Personal formula saving & curated lab collections",
    free: "basic" as const,
    lab: "check" as const,
    studio: "check" as const,
  },
  {
    fa: "کارگاه هزینه، نسخه‌بندی فرمول و برگه تولید کارگاهی",
    en: "Costing workshop, formula versioning & production sheets",
    free: "minus" as const,
    lab: "minus" as const,
    studio: "check" as const,
  },
] as const;

const FAQ_ITEMS = [
  {
    qFa: "آیا محتوای رایگان بایت حذف یا پولی می‌شود؟",
    qEn: "Will BYTE’s free content ever be removed or locked?",
    aFa: "خیر. تمامی دستورها و مقاله‌های عمومی در هر ۶ بخش، تایمرهای پخت، لیست خرید و ابزارهای پایه همیشه رایگان باقی می‌مانند.",
    aEn: "No. Public recipes and articles across all 6 worlds, cook mode, shopping lists, and core tools always stay free.",
  },
  {
    qFa: "تفاوت آزمایشگاه بایت (LAB) و استودیو (STUDIO) چیست؟",
    qEn: "What is the difference between BYTE LAB and BYTE STUDIO?",
    aFa: "آزمایشگاه برای آشپزها و نانواهای جدی است (نکات تخصصی، عیب‌یابی و ابزارهای پیشرفته). استودیو علاوه بر همه امکانات آزمایشگاه، کارگاه هزینه و برگه تولید کارگاهی را برای تیم‌ها و تولیدکنندگان باز می‌کند.",
    aEn: "BYTE LAB unlocks advanced calculators, pro tips, and troubleshooting for enthusiasts. BYTE STUDIO adds costing, versioning, and production sheets for commercial kitchens.",
  },
  {
    qFa: "پس از پایان اشتراک چه اتفاقی برای فرمول‌های ذخیره‌شده من می‌افتد؟",
    qEn: "What happens to my saved formulas if my membership expires?",
    aFa: "هیچ داده‌ای از حساب شما پاک نمی‌شود؛ فرمول‌ها و علاقه‌مندی‌های ذخیره‌شده همیشه قابل مشاهده و مدیریت هستند.",
    aEn: "Nothing is deleted from your account. Your saved formulas and favorites remain visible and preserved.",
  },
  {
    qFa: "نحوه پرداخت و فعال‌سازی عضویت چگونه است؟",
    qEn: "How does checkout and activation work?",
    aFa: "پس از ورود به حساب کاربری و انتخاب دوره (ماهانه یا سالانه)، پرداخت مستقیماً از طریق درگاه امن متصل‌شده انجام می‌شود و عضویت بلافاصله فعال می‌گردد.",
    aEn: "Sign in, select your billing period, and complete checkout directly via the configured payment gateway for instant activation.",
  },
  {
    qFa: "آیا امکان تغییر یا ارتقای پلن وجود دارد؟",
    qEn: "Can I upgrade or renew my plan later?",
    aFa: "بله، هر زمان می‌توانید از همین صفحه پلن خود را تمدید کنید یا به سطح استودیو ارتقا دهید.",
    aEn: "Yes, you can renew or upgrade to BYTE STUDIO at any time right from this page.",
  },
] as const;

export function ClubScreen({
  plans,
  initialFromSlug = null,
  clubExperience = DEFAULT_CLUB_EXPERIENCE,
}: {
  plans: PlanView[];
  initialFromSlug?: string | null;
  clubExperience?: ClubExperienceConfig;
}) {
  const { t, isFa } = useLanguage();
  const ui = UI.club as Record<string, string>;
  const { status, data: session } = useSession();

  const [membership, setMembership] = useState<MembershipView | null>(null);
  const [creatorInviteCode, setCreatorInviteCode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [activity, setActivity] = useState<KitchenActivityState>(EMPTY_KITCHEN_ACTIVITY);
  const [monthlySessions, setMonthlySessions] = useState(4);
  const [monthlyPantryIdx, setMonthlyPantryIdx] = useState(1);
  const [refCopied, setRefCopied] = useState(false);

  const milestones = computeKitchenMilestones(activity);

  useEffect(() => {
    let active = true;
    const sync = () => {
      if (active) setActivity(loadKitchenActivity());
    };
    const frame = window.requestAnimationFrame(sync);
    window.addEventListener(KITCHEN_ACTIVITY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      active = false;
      window.cancelAnimationFrame(frame);
      window.removeEventListener(KITCHEN_ACTIVITY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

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
        const data = (await res.json()) as {
          membership: MembershipView | null;
          creatorInviteCode?: string | null;
        };
        if (alive) {
          setMembership(data.membership);
          setCreatorInviteCode(
            typeof data.creatorInviteCode === "string" && data.creatorInviteCode.trim()
              ? data.creatorInviteCode.trim()
              : null,
          );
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
                  dir={isFa ? "rtl" : "ltr"}
                  aria-hidden
                  className="mt-0.5 shrink-0 rounded-base border-2 border-border bg-mustard px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-ink-on-accent"
                >
                  {isFa ? toPersianDigits(String(i + 1)) : String(i + 1).padStart(2, "0")}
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

        {clubExperience.challenge.enabled && (
          <Surface variant="raised" className="mt-6 overflow-hidden border-s-4 border-s-brand-deep bg-cream p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="mustard" size="sm" className="gap-1 font-bold">
                    <Flame className="size-3.5" aria-hidden />
                    {isFa ? clubExperience.challenge.monthLabelFa : clubExperience.challenge.monthLabelEn}
                  </Badge>
                  <Badge variant="outline" size="xs" className="bg-surface font-body font-bold text-ink">
                    {isFa ? clubExperience.challenge.badgeFa : clubExperience.challenge.badgeEn}
                  </Badge>
                  <Badge variant="outline" size="xs" className="gap-1 bg-surface font-body font-semibold text-leaf-deep">
                    <ChefHat className="size-3" aria-hidden />
                    {isFa
                      ? `تداوم هفتگی شما: ${toPersianDigits(String(milestones.currentWeekStreak))} هفته (${toPersianDigits(String(milestones.cookedThisWeek))} پخت این هفته)`
                      : `Your streak: ${milestones.currentWeekStreak}w (${milestones.cookedThisWeek} this week)`}
                  </Badge>
                </div>
                <h3 className="font-display text-lg font-bold sm:text-xl">
                  {isFa ? clubExperience.challenge.titleFa : clubExperience.challenge.titleEn}
                </h3>
                <p className="max-w-[65ch] text-sm leading-7 text-ink-soft">
                  {isFa ? clubExperience.challenge.summaryFa : clubExperience.challenge.summaryEn}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button asChild size="sm">
                  <Link
                    href={
                      clubExperience.challenge.targetRecipeSlug
                        ? `/recipes/${encodeURIComponent(clubExperience.challenge.targetRecipeSlug)}`
                        : "/recipes"
                    }
                  >
                    {isFa ? "شروع پخت چالش" : "Start challenge recipe"}
                  </Link>
                </Button>
                {clubExperience.challenge.targetToolSlug && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/tools/${encodeURIComponent(clubExperience.challenge.targetToolSlug)}`}>
                      {isFa ? "باز کردن ابزار چالش" : "Open challenge tool"}
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="mt-4 rounded-base border-2 border-dashed border-border/45 bg-surface p-3">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-deep">
                {isFa ? "چک‌لیست تخصصی LAB برای برنده شدن در چالش" : "BYTE LAB Challenge Insider Note"}
              </p>
              <p
                className={cn(
                  "mt-1 text-xs leading-6 text-ink-soft",
                  !isMember && "select-none blur-[3px]",
                )}
              >
                {isFa ? clubExperience.challenge.proTipTeaserFa : clubExperience.challenge.proTipTeaserEn}
              </p>
            </div>
          </Surface>
        )}
      </PageSection>

      {/* ---------------- plans ---------------- */}
      <PageSection id="membership" tone="cream" border="bottom" reveal>
        <Suspense fallback={null}>
          <ClubFromBanner initialFromSlug={initialFromSlug} isFa={isFa} />
        </Suspense>
        <SectionHeader kicker={ui.plans_kicker} title={isFa ? ui.plans_title_fa : ui.plans_title_en} />

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Card className="gap-0 p-6">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-leaf-deep">BYTE · FREE</p>
            <h3 className="mt-2 font-display text-xl font-bold">{isFa ? "بایت" : "BYTE"}</h3>
            <p className="mt-2 text-sm leading-6 text-ink-soft">{isFa ? "برای کشف دنیای غذا و استفاده از امکانات پایهٔ بایت." : "Discover food culture and use BYTE’s everyday essentials."}</p>
            <ul className="body-fa mt-5 flex-1 space-y-2 border-t-2 border-line pt-4">
              {(isFa
                ? ["محتوای عمومی در شش بخش بایت", "ابزارهای پایه، تبدیل واحد و محاسبهٔ پرس", "علاقه‌مندی، دیدگاه، تایمر و حالت پخت", "فرمول‌های فعلی و محتوای ذخیره‌شدهٔ شما"]
                : ["Public content across BYTE’s six sections", "Core tools, unit conversion and serving math", "Favorites, comments, timers and cook mode", "Existing saved formulas and personal content"]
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

        {!plans.some((plan) => plan.canPurchase) && (
          <Alert className="mt-8 bg-surface-dim shadow-none">
            <AlertDescription className="w-full text-center text-sm leading-7 text-ink-soft">
              {isFa
                ? "عضویت آزمایشگاه و استودیو به‌زودی هم‌زمان با فعال‌شدن درگاه پرداخت باز می‌شود. تا آن زمان تمام محتوا و ابزارهای عمومی بایت رایگان در دسترس شماست."
                : "LAB and STUDIO memberships will open as soon as payment checkout goes live. Until then, all public BYTE recipes and tools remain free to explore."}
            </AlertDescription>
          </Alert>
        )}

        {/* Interactive Value Calculator + STUDIO Preview + Referral */}
        <div className="mt-8 grid gap-5 lg:grid-cols-2">
          <Surface variant="raised" className="flex flex-col justify-between gap-4 bg-surface p-5 sm:p-6">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                BYTE · VALUE CALC
              </p>
              <h3 className="mt-1 font-display text-lg font-bold">
                {isFa ? "حسابگر سریع صرفه‌جویی ماهانه با کلاب" : "Monthly Club Savings Estimator"}
              </h3>
              <p className="mt-1 text-xs leading-6 text-ink-soft">
                {isFa
                  ? `با جلوگیری از خطاهای پخت، کاهش خرید بیرون و تخفیف ${toPersianDigits(String(clubExperience.perks.shopDiscountPct))}٪ فروشگاه برای اعضا:`
                  : `Combine home-kitchen savings with ${clubExperience.perks.shopDiscountPct}% member pantry perks:`}
              </p>

              <div className="mt-4 space-y-3">
                <label className="block space-y-1">
                  <span className="flex justify-between font-body text-xs font-bold">
                    <span>{isFa ? "نوبت پخت یا دم‌آوری در ماه:" : "Monthly recipes & brews:"}</span>
                    <span dir="ltr" className="font-mono text-brand-deep">
                      {isFa ? toPersianDigits(String(monthlySessions)) : monthlySessions}
                    </span>
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={monthlySessions}
                    onChange={(e) => setMonthlySessions(Number(e.target.value))}
                    className="w-full accent-[var(--color-brand-deep)]"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="block font-body text-xs font-bold">
                    {isFa ? "خرید ماهانه تجهیزات و مواد از فروشگاه:" : "Monthly pantry & gear spend:"}
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 1_500_000, 3_000_000].map((amount, idx) => (
                      <Button
                        key={amount}
                        type="button"
                        size="xs"
                        variant={monthlyPantryIdx === idx ? "mustard" : "outline"}
                        onClick={() => setMonthlyPantryIdx(idx)}
                        className="font-body text-xs font-bold"
                      >
                        {amount === 0
                          ? isFa ? "بدون خرید" : "None"
                          : formatToman(BigInt(amount), isFa)}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-base border-2 border-border bg-cream p-3.5">
              <p className="font-body text-xs text-ink-soft">
                {isFa ? "برآورد ارزش و صرفه‌جویی ماهانه شما:" : "Estimated monthly value:"}
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-leaf-deep">
                {formatToman(
                  BigInt(
                    monthlySessions * 45_000 +
                      Math.round(([0, 1_500_000, 3_000_000][monthlyPantryIdx] ?? 0) * (clubExperience.perks.shopDiscountPct / 100)),
                  ),
                  isFa,
                )}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-ink-soft">
                <Store className="size-3.5 text-brand-deep" aria-hidden />
                {isFa
                  ? `تخفیف ${toPersianDigits(String(clubExperience.perks.shopDiscountPct))}٪ فروشگاه + ارسال رایگان اعضا از ${formatToman(BigInt(clubExperience.perks.clubFreeShippingToman), true)}`
                  : `${clubExperience.perks.shopDiscountPct}% member shop discount + free shipping from ${formatToman(BigInt(clubExperience.perks.clubFreeShippingToman), false)}`}
              </p>
            </div>
          </Surface>

          <div className="flex flex-col gap-5">
            {clubExperience.studioShowcase.enabled && (
              <Surface variant="raised" className="border-s-4 border-s-mustard bg-surface p-5 text-ink sm:p-6">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p
                      className={cn(
                        "font-bold text-brand-deep",
                        isFa ? "font-body text-[11px]" : "font-mono text-[10px] uppercase tracking-widest",
                      )}
                    >
                      {isFa ? "پیش‌نمایش کارگاه بایت استودیو" : "BYTE STUDIO · WORKSHOP PREVIEW"}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-ink sm:text-lg">
                      {isFa ? clubExperience.studioShowcase.headlineFa : clubExperience.studioShowcase.headlineEn}
                    </h3>
                  </div>
                  <ClipboardCheck className="size-5 shrink-0 text-brand-deep" aria-hidden />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-base border border-line bg-surface-dim p-3 font-mono text-xs">
                  <div>
                    <span className="block text-[9px] text-ink-soft">{isFa ? "وزن کل خمیر" : "BATCH WEIGHT"}</span>
                    <strong className="text-brand-deep">۱۲٫۴ kg</strong>
                  </div>
                  <div>
                    <span className="block text-[9px] text-ink-soft">{isFa ? "هزینه هر چانه" : "UNIT COST"}</span>
                    <strong className="text-ink">۳۸٬۵۰۰ T</strong>
                  </div>
                  <div>
                    <span className="block text-[9px] text-ink-soft">{isFa ? "حاشیه سود" : "MARGIN"}</span>
                    <strong className="text-leaf-deep">۴۲٪</strong>
                  </div>
                </div>

                <Button asChild size="sm" variant="mustard" className="mt-4 text-xs">
                  <Link href="/tools/production">
                    {isFa ? "مشاهده کارگاه تولید (STUDIO)" : "Open Production Workshop"}
                  </Link>
                </Button>
              </Surface>
            )}

            <Surface variant="raised" className="flex flex-1 flex-col justify-between bg-surface p-5">
              <div>
                <p className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-brand-deep">
                  <Gift className="size-3.5" aria-hidden />
                  {creatorInviteCode
                    ? (isFa ? "لینک دعوت کریتور تأییدشده" : "VERIFIED CREATOR INVITE")
                    : (isFa ? "برنامه کریتورهای بایت" : "BYTE CREATOR PROGRAM")}
                </p>
                <p className="mt-1.5 text-sm font-bold text-ink">
                  {creatorInviteCode
                    ? (isFa
                        ? "لینک اختصاصی دعوت کریتور خود را با همراهانتان به اشتراک بگذارید."
                        : "Share your verified creator invite link with your kitchen community.")
                    : (isFa
                        ? "دستورهای خود را در بایت منتشر کنید، نشان کریتور تأییدشده بگیرید و لینک دعوت اختصاصی داشته باشید."
                        : "Publish recipes on BYTE, unlock verified creator status, and get your own referral invite link.")}
                </p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {creatorInviteCode ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const base = typeof window !== "undefined" ? window.location.origin : "https://byte.food";
                      const link = `${base}/join?ref=${encodeURIComponent(creatorInviteCode)}`;
                      if (navigator.clipboard?.writeText) {
                        void navigator.clipboard.writeText(link).then(() => {
                          setRefCopied(true);
                          window.setTimeout(() => setRefCopied(false), 2500);
                        });
                      }
                    }}
                    className="gap-1.5 font-body text-xs font-bold"
                  >
                    <Copy className="size-3.5" aria-hidden />
                    {refCopied
                      ? isFa ? "لینک دعوت کپی شد ✓" : "Invite link copied ✓"
                      : isFa ? "کپی لینک دعوت اختصاصی" : "Copy creator invite link"}
                  </Button>
                ) : (
                  <Button asChild size="sm" variant="outline" className="gap-1.5 font-body text-xs font-bold">
                    <Link href="/creator">
                      {isFa ? "مشاهده برنامه کریتورها" : "Explore Creator Program"}
                    </Link>
                  </Button>
                )}
              </div>
            </Surface>
          </div>
        </div>
      </PageSection>

      {/* ---------------- comparison matrix ---------------- */}
      <PageSection tone="dim" border="bottom" ariaLabel={isFa ? "مقایسه سطح‌های عضویت" : "Compare membership tiers"}>
        <SectionHeader
          kicker="BYTE · COMPARE"
          title={isFa ? "مقایسه کامل امکانات سطح‌ها" : "Compare tiers side by side"}
          className="mb-6"
        />
        <div className="overflow-x-auto rounded-base border-2 border-border bg-surface shadow-hard-sm">
          <table className="w-full min-w-[600px] border-collapse text-start text-sm">
            <thead>
              <tr className="border-b-2 border-border bg-surface-dim">
                <th scope="col" className="p-4 text-start font-display font-bold">
                  {isFa ? "امکانات و دسترسی" : "Feature"}
                </th>
                <th scope="col" className="w-32 p-4 text-center font-display font-bold text-leaf-deep">
                  {isFa ? "بایت (رایگان)" : "BYTE Free"}
                </th>
                <th scope="col" className="w-36 p-4 text-center font-display font-bold text-brand-deep">
                  {isFa ? "آزمایشگاه (LAB)" : "BYTE LAB"}
                </th>
                <th scope="col" className="w-36 p-4 text-center font-display font-bold text-ink">
                  {isFa ? "استودیو (STUDIO)" : "BYTE STUDIO"}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {COMPARISON_ROWS.map((row) => (
                <tr key={row.en} className="transition-colors hover:bg-cream/60">
                  <th scope="row" className="p-4 text-start font-body text-sm font-medium text-ink">
                    {isFa ? row.fa : row.en}
                  </th>
                  {(["free", "lab", "studio"] as const).map((tierKey) => {
                    const cell = row[tierKey];
                    return (
                      <td key={tierKey} className="p-4 text-center">
                        {cell === "check" ? (
                          <span className="inline-flex items-center justify-center text-leaf-deep" aria-label={isFa ? "دارد" : "Included"}>
                            <Check className="size-4 stroke-[2.5]" aria-hidden />
                          </span>
                        ) : cell === "minus" ? (
                          <span className="inline-flex items-center justify-center text-ink-soft" aria-label={isFa ? "ندارد" : "Not included"}>
                            <Minus className="size-4" aria-hidden />
                          </span>
                        ) : (
                          <span className="rounded-base border border-border/50 bg-cream px-2 py-0.5 font-body text-xs font-semibold text-ink-soft">
                            {isFa ? "پایه" : "Basic"}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PageSection>

      {/* ---------------- FAQ ---------------- */}
      <PageSection tone="cream" border="none" className="flex-1" ariaLabel={isFa ? "پرسش‌های متداول عضویت" : "Membership FAQ"}>
        <SectionHeader
          kicker="BYTE · FAQ"
          title={isFa ? "پرسش‌های متداول درباره عضویت" : "Frequently asked questions"}
          className="mb-6"
        />
        <div className="space-y-3">
          {FAQ_ITEMS.map((item) => (
            <details
              key={item.qEn}
              className="group rounded-base border-2 border-border bg-surface p-4 shadow-hard-xs"
            >
              <summary className="cursor-pointer list-none font-display text-base font-bold leading-snug text-ink">
                <span className="flex items-center justify-between gap-3">
                  <span>{isFa ? item.qFa : item.qEn}</span>
                  <span aria-hidden className="font-mono text-xs text-brand-deep group-open:hidden">+</span>
                  <span aria-hidden className="hidden font-mono text-xs text-brand-deep group-open:inline">−</span>
                </span>
              </summary>
              <p className="mt-3 border-t border-line pt-3 text-sm leading-7 text-ink-soft">
                {isFa ? item.aFa : item.aEn}
              </p>
            </details>
          ))}
        </div>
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
  const savingsPct = computeYearlySavingsPercent(plans);
  const monthlyEquivalent =
    plan.interval === "yearly" && priceToman !== null ? Math.round(priceToman / 12) : null;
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
        {plans.map((option) => (
          <Button
            key={option.id}
            type="button"
            size="sm"
            variant={option.id === plan.id ? "mustard" : "outline"}
            aria-pressed={option.id === plan.id}
            onClick={() => setSelectedId(option.id)}
            className="min-h-11 gap-1.5 text-[10px] sm:min-h-[38px]"
          >
            <span>{option.interval === "yearly" ? (isFa ? "۳۶۵ روز" : "365 days") : (isFa ? "۳۰ روز" : "30 days")}</span>
            {option.interval === "yearly" && savingsPct !== null && (
              <span className="rounded-base border border-border bg-leaf px-1.5 py-0.5 font-body text-[9px] font-bold text-ink">
                {isFa ? `صرفه‌جویی ${toPersianDigits(String(savingsPct))}٪` : `Save ${savingsPct}%`}
              </span>
            )}
          </Button>
        ))}
      </div>
      <p dir={isFa ? "rtl" : "ltr"} className="mt-4 font-mono text-2xl font-bold tracking-tight">
        {priceToman === null
          ? (isFa ? "قیمت اعلام نشده" : "Price not announced")
          : <>{priceToman.toLocaleString(isFa ? "fa-IR" : "en-US")}<span className="ms-1.5 text-xs text-ink-soft">{isFa ? "تومان" : "Toman"}</span><span className="ms-1 text-xs font-bold uppercase text-brand-deep">{intervalSuffix(plan.interval, isFa, ui)}</span></>}
      </p>
      {monthlyEquivalent !== null && (
        <p className="mt-1 font-body text-xs font-semibold text-leaf-deep">
          {isFa
            ? `معادل ماهانه ${monthlyEquivalent.toLocaleString("fa-IR")} تومان`
            : `~${monthlyEquivalent.toLocaleString("en-US")} Toman / mo`}
        </p>
      )}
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
  const [couponInput, setCouponInput] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountToman: number;
    labelFa: string;
    labelEn: string;
  } | null>(null);
  const [couponError, setCouponError] = useState("");
  const planPriceToman = displayPriceToman(plan);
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
    <div className="space-y-2.5">
      {isMember && (
        <p className="mb-1 flex items-center gap-2 font-mono text-[10px] font-bold text-leaf-deep">
          <Crown className="h-3.5 w-3.5" aria-hidden />
          {isFa ? ui.badge_member_fa : ui.badge_member_en}
        </p>
      )}
      {planPriceToman !== null && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Input
              dir="ltr"
              value={couponInput}
              onChange={(e) => {
                setCouponInput(e.target.value.toUpperCase());
                setCouponError("");
              }}
              placeholder={isFa ? "کد تخفیف (اختیاری)" : "Promo code (optional)"}
              className="h-8 bg-surface font-mono text-xs"
            />
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={couponChecking || !couponInput.trim()}
              onClick={async () => {
                const code = couponInput.trim();
                if (!code) return;
                setCouponChecking(true);
                setCouponError("");
                try {
                  const res = await fetch("/api/coupons/validate", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ code, scope: "club", subtotalToman: planPriceToman }),
                  });
                  const payload = (await res.json().catch(() => ({}))) as {
                    valid?: boolean;
                    code?: string;
                    discountToman?: string;
                    labelFa?: string;
                    labelEn?: string;
                    reason?: string;
                  };
                  if (!res.ok || !payload.valid) {
                    setAppliedCoupon(null);
                    setCouponError(
                      isFa ? "کد تخفیف معتبر نیست یا منقضی شده است." : "Coupon is invalid or expired.",
                    );
                    return;
                  }
                  setAppliedCoupon({
                    code: payload.code || code.toUpperCase(),
                    discountToman: Number(payload.discountToman || "0"),
                    labelFa: payload.labelFa || "",
                    labelEn: payload.labelEn || "",
                  });
                } catch {
                  setCouponError(isFa ? "بررسی کد تخفیف ناموفق بود." : "Could not validate coupon.");
                } finally {
                  setCouponChecking(false);
                }
              }}
              className="h-8 shrink-0 gap-1 text-[10px]"
            >
              <Tag className="size-3" aria-hidden />
              {couponChecking ? (isFa ? "…" : "…") : (isFa ? "اعمال" : "Apply")}
            </Button>
          </div>
          {appliedCoupon && (
            <div className="flex items-center justify-between gap-2 rounded-base border border-leaf-deep/40 bg-leaf/15 px-2.5 py-1 text-[11px] font-bold text-leaf-deep">
              <span>
                {appliedCoupon.code}: −{formatToman(BigInt(appliedCoupon.discountToman), isFa)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponInput("");
                }}
                className="underline hover:text-ink"
              >
                {isFa ? "حذف" : "Remove"}
              </button>
            </div>
          )}
          {couponError && <p className="text-[11px] font-semibold text-brand-deep">{couponError}</p>}
        </div>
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
              body: JSON.stringify({
                planId: plan.id,
                ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
              }),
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
            setCheckoutError(
              code === "payment_unavailable"
                ? (isFa ? "پرداخت آنلاین هنوز فعال نشده است." : "Online checkout is not enabled yet.")
                : code === "invalid_coupon"
                  ? (isFa ? "کد تخفیف واردشده معتبر نیست." : "The applied coupon code is no longer valid.")
                  : (isFa ? "شروع پرداخت انجام نشد؛ دوباره تلاش کنید." : "Could not start checkout. Please retry."),
            );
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
