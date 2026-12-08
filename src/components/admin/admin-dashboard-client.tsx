"use client";

import Link from "next/link";
import { BarChart3, Eye, FilePlus2, Heart, MousePointerClick, Newspaper, PackagePlus, SearchCheck, Settings, Wrench } from "lucide-react";
import { AdminEmptyState, AdminPageHeader } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { recentEditHref } from "@/lib/admin/recent-links";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import type { AdminDashboardPulse } from "@/lib/repositories/admin-analytics";
import type { DashboardStats, RecentEditRow } from "@/lib/repositories/admin-stats";
import { cn } from "@/lib/utils";

const KIND_VARIANT: Record<RecentEditRow["kind"], "brand" | "mustard" | "success"> = {
  recipe: "brand",
  article: "mustard",
  product: "success",
};

const KIND_LABEL: Record<RecentEditRow["kind"], { fa: string; en: string }> = {
  recipe: { fa: "دستورپخت", en: "Recipe" },
  article: { fa: "مقاله", en: "Article" },
  product: { fa: "محصول", en: "Product" },
};

const PANEL_PREVIEWS = [
  { href: "/creator/panel", fa: "پنل کریتور", en: "Creator Panel" },
  { href: "/partner/panel", fa: "پنل همکار", en: "Partner Panel" },
  { href: "/me", fa: "پنل کاربر", en: "User Panel" },
] as const;

export function AdminDashboardClient({
  stats,
  recent,
  liveToolsCount,
  pulse,
}: {
  stats: DashboardStats;
  recent: RecentEditRow[];
  liveToolsCount: number;
  pulse?: AdminDashboardPulse;
}) {
  const { dir, isFa, text, num } = useAdminLang();

  const quickActions = [
    { href: "/admin/analytics", label: text("آمار، کلیک و سئو", "Analytics & SEO"), Icon: BarChart3 },
    { href: "/admin/recipes/new", label: text("دستور جدید", "New recipe"), Icon: FilePlus2 },
    { href: "/admin/articles/new", label: text("مقاله جدید", "New article"), Icon: Newspaper },
    { href: "/admin/products/new", label: text("محصول جدید", "New product"), Icon: PackagePlus },
    { href: "/admin/tools", label: text("مدیریت ابزارها", "Manage tools"), Icon: Wrench },
    { href: "/admin/settings", label: text("کنترل‌سنتر سایت", "Site control"), Icon: Settings },
  ];

  const statCards = [
    { label: text("دستورپخت‌ها", "Recipes"), total: stats.recipes.total, draft: stats.recipes.draft },
    { label: text("مقاله‌ها", "Articles"), total: stats.articles.total, draft: stats.articles.draft },
    { label: text("محصولات فروشگاه", "Products"), total: stats.products.total, draft: stats.products.draft },
  ];

  const totalPendingApprovalsAndVerifications = stats.pending.approvals + (pulse?.pendingVerifications ?? 0);
  const pendingCards = [
    { label: text("بررسی محتوا و تأیید هویت", "Approvals & Verifications"), n: totalPendingApprovalsAndVerifications, href: "/admin/approvals" },
    { label: text("دیدگاه‌های در انتظار", "Pending comments"), n: stats.pending.comments, href: "/admin/comments" },
    { label: text("درخواست‌های همکاری", "Pending partners"), n: stats.pending.partners, href: "/admin/partners" },
  ];

  return (
    <div className="space-y-6" dir={dir}>
      {/* ── نوار آمار زنده ── */}
      <section aria-label={text("آمار وضعیت محتوا", "Content state strip")} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <Surface key={card.label} variant="raised" className="p-4">
            <p className="font-body text-xs font-bold text-ink-soft">{card.label}</p>
            <p className="mt-2 font-display text-3xl font-bold leading-none">
              {num(card.total)}
            </p>
            <p className="mt-2 font-body text-xs text-ink-soft">
              {text("منتشرشده", "Published")} {num(card.total - card.draft)} · {text("پیش‌نویس", "Draft")} {num(card.draft)}
            </p>
          </Surface>
        ))}

        {pendingCards.map((card) => (
          <Link key={card.href} href={card.href} className="block">
            <Surface
              variant="raised"
              className={cn(
                "p-4 transition-colors hover:border-mustard",
                card.n > 0 && "bg-brand-deep text-surface",
              )}
            >
              <p className={cn("font-body text-xs font-bold", card.n > 0 ? "text-surface/90" : "text-ink-soft")}>
                {card.label}
              </p>
              <p className="mt-2 font-display text-3xl font-bold leading-none">
                {num(card.n)}
              </p>
              <p className={cn("mt-2 font-body text-xs", card.n > 0 ? "text-surface/90" : "text-ink-soft")}>
                {card.n > 0 ? text("نیازمند بررسی", "Awaiting review") : text("همه بررسی شده‌اند ✓", "All clear ✓")}
              </p>
            </Surface>
          </Link>
        ))}

        <Link href="/admin/tools" className="block">
          <Surface variant="raised" className="p-4 transition-colors hover:border-mustard">
            <p className="flex items-center gap-1.5 font-body text-xs font-bold text-ink-soft">
              <Wrench className="size-3.5 text-brand-deep" aria-hidden />
              {text("ابزارهای بایت", "BYTE Tools")}
            </p>
            <p className="mt-2 font-display text-3xl font-bold leading-none text-ink">
              {num(liveToolsCount)}
            </p>
            <p className="mt-2 font-body text-xs text-brand-deep">
              {text("مدیریت رایگان/اشتراکی و نمایش ←", "Manage free/member & display →")}
            </p>
          </Surface>
        </Link>

        <Surface variant="raised" className="p-4">
          <p className="font-body text-xs font-bold text-ink-soft">{text("کاربران / برچسب‌ها", "Users / Tags")}</p>
          <p className="mt-2 font-display text-3xl font-bold leading-none">
            {num(stats.users.total)}
            <span className="mx-1.5 text-xl text-ink-soft">/</span>
            {num(stats.tags)}
          </p>
          <p className="mt-2 font-body text-xs text-ink-soft">
            {text("تیم تحریریه و مدیران:", "Staff accounts:")} {num(stats.users.staff)}
          </p>
        </Surface>
      </section>

      <AdminPageHeader
        kicker="BYTE · CONTROL ROOM"
        title={text("اتاق فرمان بایت", "BYTE Control Room")}
        subtitle={text("نمای زنده از وضعیت محتوا، ابزارها و صف‌های بررسی", "Live status of content, tools and review queues")}
        actions={
          <>
            {quickActions.map(({ href, label, Icon }) => (
              <Button key={href} asChild variant="neutral" size="sm" className="font-body text-xs font-bold">
                <Link href={href}>
                  <Icon aria-hidden />
                  {label}
                </Link>
              </Button>
            ))}
            <Badge variant="success" size="default" className="min-h-[38px] font-body text-xs">
              <span aria-hidden className="size-2 rounded-full bg-leaf-deep" />
              {text("سیستم آنلاین", "System online")}
            </Badge>
          </>
        }
      />

      {/* نوار ورود سریع به پنل‌های اختصاصی نقش‌ها */}
      <Surface variant="raised" className="flex flex-wrap items-center gap-2 p-4">
        <span className="font-body text-xs font-bold text-ink">
          {text("مشاهده پنل‌های اختصاصی نقش‌ها (پیش‌نمایش مدیر):", "Preview role panels (Admin view):")}
        </span>
        {PANEL_PREVIEWS.map((panel) => (
          <Button key={panel.href} asChild variant="outline" size="xs" className="font-body text-xs font-bold">
            <Link href={panel.href}>{isFa ? panel.fa : panel.en}</Link>
          </Button>
        ))}
      </Surface>

      {/* نبض آمار بازدید، کلیک و سئو */}
      {pulse && (
        <Surface variant="raised" asChild className="p-4">
          <section aria-label={text("نبض آمار، کلیک و سئو", "Analytics, Clicks & SEO Pulse")}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
              <p className="font-display text-sm font-bold text-ink">
                {text("نبض آمار بازدید، کلیک و سلامت سئو", "Analytics, Clicks & SEO Pulse")}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline" size="xs" className="font-body text-xs font-bold">
                  <Link href="/admin/settings">{text("انتخاب هیروی پربازدید", "Hero curation")}</Link>
                </Button>
                <Button asChild variant="mustard" size="xs" className="font-body text-xs font-bold">
                  <Link href="/admin/analytics">{text("گزارش کامل آمار و سئو ←", "Full Analytics & SEO →")}</Link>
                </Button>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Link href="/admin/analytics" className="rounded-base border border-border/40 bg-cream p-3 transition-colors hover:border-brand-deep">
                <p className="flex items-center gap-1.5 font-body text-xs text-ink-soft">
                  <Eye className="size-3.5 text-brand-deep" aria-hidden />
                  {text("بازدید ۳۰ روزه", "30d Views")}
                </p>
                <p className="mt-1 font-display text-2xl font-bold">{num(pulse.views30d)}</p>
                <p className="mt-0.5 font-body text-[11px] text-ink-soft">
                  {text("۷ روز اخیر:", "7d:")} {num(pulse.views7d)}
                </p>
              </Link>
              <Link href="/admin/ads" className="rounded-base border border-border/40 bg-cream p-3 transition-colors hover:border-brand-deep">
                <p className="flex items-center gap-1.5 font-body text-xs text-ink-soft">
                  <MousePointerClick className="size-3.5 text-brand-deep" aria-hidden />
                  {text("کلیک تبلیغات", "Ad Clicks")}
                </p>
                <p className="mt-1 font-display text-2xl font-bold">{num(pulse.adClicksTotal)}</p>
                <p className="mt-0.5 font-body text-[11px] text-ink-soft">
                  {text("کمپین‌های ثبت‌شده", "Banner campaigns")}
                </p>
              </Link>
              <Link href="/admin/analytics" className="rounded-base border border-border/40 bg-cream p-3 transition-colors hover:border-brand-deep">
                <p className="flex items-center gap-1.5 font-body text-xs text-ink-soft">
                  <Heart className="size-3.5 text-brand-deep" aria-hidden />
                  {text("کل علاقه‌مندی‌ها", "Total Favorites")}
                </p>
                <p className="mt-1 font-display text-2xl font-bold">{num(pulse.favoritesTotal)}</p>
                <p className="mt-0.5 font-body text-[11px] text-ink-soft">
                  {text("ذخیره‌شده توسط کاربران", "Saved by users")}
                </p>
              </Link>
              <Link href="/admin/analytics" className="rounded-base border border-border/40 bg-cream p-3 transition-colors hover:border-brand-deep">
                <p className="flex items-center gap-1.5 font-body text-xs text-ink-soft">
                  <SearchCheck className="size-3.5 text-leaf-deep" aria-hidden />
                  {text("سلامت متادیتای سئو", "SEO Metadata Score")}
                </p>
                <p className="mt-1 font-display text-2xl font-bold">{num(pulse.seoScorePct)}%</p>
                <p className="mt-0.5 font-body text-[11px] text-brand-deep">
                  {text("بررسی نواقص سئو ←", "Inspect SEO issues →")}
                </p>
              </Link>
            </div>
          </section>
        </Surface>
      )}

      {/* آمار محتوای منتشرشده */}
      <Surface variant="raised" asChild className="p-4">
        <section aria-label={text("خلاصه محتوای منتشرشده", "Quick stats")}>
          <p className="font-body text-xs font-bold text-ink-soft">{text("آمار محتوای فعال روی سایت", "Published content stats")}</p>
          <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <p className="font-body text-xs text-ink-soft">{text("دستورپخت‌های منتشرشده", "Published recipes")}</p>
              <p className="mt-1 font-display text-2xl font-bold">
                {num(stats.recipes.total - stats.recipes.draft)}
              </p>
            </div>
            <div>
              <p className="font-body text-xs text-ink-soft">{text("مقاله‌های منتشرشده", "Published articles")}</p>
              <p className="mt-1 font-display text-2xl font-bold">
                {num(stats.articles.total - stats.articles.draft)}
              </p>
            </div>
            <div>
              <p className="font-body text-xs text-ink-soft">{text("محصولات منتشرشده", "Published products")}</p>
              <p className="mt-1 font-display text-2xl font-bold">
                {num(stats.products.total - stats.products.draft)}
              </p>
            </div>
          </div>
        </section>
      </Surface>

      {/* آخرین ویرایش‌ها */}
      <section aria-label={text("آخرین محتوای ویرایش‌شده", "Recently edited content")}>
        <Surface variant="raised" className="overflow-hidden">
          <div className="flex items-center justify-between border-b-2 border-border bg-surface-dim px-4 py-3">
            <h2 className="font-display text-sm font-bold text-ink">{text("آخرین ویرایش‌ها", "Recently edited")}</h2>
            <span className="font-body text-xs text-ink-soft">{text("جدیدترین تغییرات", "Latest updates")}</span>
          </div>
          {recent.length === 0 ? (
            <div className="p-4">
              <AdminEmptyState message={text("هنوز محتوایی ثبت نشده است.", "No content rows yet.")} />
            </div>
          ) : (
            <ul className="divide-y-2 divide-line">
              {recent.map((row) => (
                <li key={`${row.kind}-${row.slug}`}>
                  <Link
                    href={recentEditHref(row.kind, row.slug)}
                    className="flex min-h-[44px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-dim"
                  >
                    <Badge variant={KIND_VARIANT[row.kind]} size="xs" className="font-body">
                      {isFa ? KIND_LABEL[row.kind].fa : KIND_LABEL[row.kind].en}
                    </Badge>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-ink">
                      {row.titleFa || row.slug}
                    </span>
                    <Badge variant={row.published ? "success" : "mustard"} size="xs" className="font-body">
                      {row.published ? text("منتشرشده", "Published") : text("پیش‌نویس", "Draft")}
                    </Badge>
                    <span
                      dir="ltr"
                      data-number-locale="latin"
                      className="hidden shrink-0 font-mono text-[10px] tabular-nums text-ink-soft sm:block"
                    >
                      {row.updatedAt.slice(0, 16).replace("T", " ")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Surface>
      </section>
    </div>
  );
}
