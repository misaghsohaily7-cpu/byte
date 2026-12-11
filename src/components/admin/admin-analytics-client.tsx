"use client";

import Link from "next/link";
import {
  AlertTriangle,
  BarChart3,
  ExternalLink,
  Eye,
  Heart,
  MousePointerClick,
  SearchCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { AdminEmptyState, AdminPageHeader } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import type { AdminAnalyticsOverview, SeoMissingField } from "@/lib/repositories/admin-analytics";

const SEO_FIELD_LABEL: Record<SeoMissingField, { fa: string; en: string }> = {
  metaTitle: { fa: "عنوان سئو", en: "Meta title" },
  metaDesc: { fa: "توضیحات سئو", en: "Meta desc" },
  cover: { fa: "تصویر کاور", en: "Cover" },
  titleEn: { fa: "عنوان انگلیسی", en: "EN title" },
};

const KIND_LABEL: Record<"recipe" | "article" | "product", { fa: string; en: string }> = {
  recipe: { fa: "دستورپخت", en: "Recipe" },
  article: { fa: "مقاله", en: "Article" },
  product: { fa: "محصول", en: "Product" },
};

export function AdminAnalyticsClient({ data }: { data: AdminAnalyticsOverview }) {
  const { dir, isFa, text, num } = useAdminLang();
  const { summary, viewsByType, dailySeries, topReferrers, adCampaigns, topRecipes, topArticles, topProducts, seoAudit } = data;
  const maxDailyViews = Math.max(1, ...dailySeries.map((d) => d.views));

  const kpis = [
    {
      label: text("بازدید ۳۰ روز اخیر", "30-day Views"),
      value: num(summary.views30d),
      sub: `${text("۷ روز اخیر:", "7d:")} ${num(summary.views7d)}`,
      Icon: Eye,
    },
    {
      label: text("بازدیدکننده یکتا (۳۰ روز)", "Unique Visitors (30d)"),
      value: num(summary.uniqueVisitors30d),
      sub: `${text("کاربران جدید:", "New users:")} ${num(summary.newUsers30d)}`,
      Icon: Users,
    },
    {
      label: text("کلیک بنر و کمپین‌ها", "Total Ad Clicks"),
      value: num(summary.adClicksTotal),
      sub: `${text("بنر فعال:", "Active ads:")} ${num(summary.activeAdsCount)}`,
      Icon: MousePointerClick,
    },
    {
      label: text("علاقه‌مندی و سفارش‌ها", "Favorites & Orders"),
      value: num(summary.favoritesTotal),
      sub: `${text("سفارش ثبت‌شده:", "Orders:")} ${num(summary.ordersTotal)}`,
      Icon: Heart,
    },
    {
      label: text("امتیاز سلامت سئو", "SEO Health Score"),
      value: `${num(summary.seoScorePct)}%`,
      sub: `${num(seoAudit.totalPublished)} ${text("محتوای منتشرشده", "published items")}`,
      Icon: SearchCheck,
    },
  ];

  return (
    <div className="space-y-6" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <AdminPageHeader
        kicker="BYTE · ANALYTICS, CLICKS & SEO"
        title={text("آمار بازدید، کلیک و مرکز کنترل سئو", "Analytics, Clicks & SEO Center")}
        subtitle={text(
          "پایش زنده بازدید دستورها، مقاله‌ها و محصولات، کلیک بنرهای تبلیغاتی، ورودی‌های ارجاع و سلامت متادیتای سئو",
          "Live views across recipes, articles & products, ad banner clicks, top referrers and metadata SEO health",
        )}
        actions={
          <>
            <Button asChild variant="outline" size="sm" className="font-body text-xs font-bold">
              <Link href="/admin/settings">
                <Sparkles className="size-3.5" aria-hidden />
                {text("تنظیم هیرو بر اساس محبوبیت", "Hero Curation")}
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" className="font-body text-xs font-bold">
              <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" aria-hidden />
                {text("نقشه سایت (Sitemap)", "Sitemap.xml")}
              </a>
            </Button>
            <Button asChild variant="outline" size="sm" className="font-body text-xs font-bold">
              <a href="/robots.txt" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5" aria-hidden />
                robots.txt
              </a>
            </Button>
          </>
        }
      />

      {/* KPI Strip */}
      <section aria-label={text("شاخص‌های کلیدی", "Key metrics")} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {kpis.map(({ label, value, sub, Icon }) => (
          <Surface key={label} variant="raised" className="p-4">
            <p className="flex items-center gap-1.5 font-body text-xs font-bold text-ink-soft">
              <Icon className="size-3.5 text-brand-deep" aria-hidden />
              {label}
            </p>
            <p className="mt-2 font-display text-3xl font-bold leading-none text-ink">{value}</p>
            <p className="mt-2 font-body text-xs text-ink-soft">{sub}</p>
          </Surface>
        ))}
      </section>

      <Tabs defaultValue="traffic" className="space-y-4">
        <TabsList>
          <TabsTrigger value="traffic" className="gap-1.5 font-body text-xs font-bold">
            <BarChart3 className="size-3.5" aria-hidden />
            {text("آمار بازدید و ترافیک", "Traffic & Views")}
          </TabsTrigger>
          <TabsTrigger value="clicks" className="gap-1.5 font-body text-xs font-bold">
            <MousePointerClick className="size-3.5" aria-hidden />
            {text("کلیک‌ها و تعامل", "Clicks & Engagement")}
          </TabsTrigger>
          <TabsTrigger value="seo" className="gap-1.5 font-body text-xs font-bold">
            <SearchCheck className="size-3.5" aria-hidden />
            {text("سلامت و خطاهای سئو", "SEO Health Audit")}
            {seoAudit.issues.length > 0 && (
              <Badge variant="brand" size="xs">
                {num(seoAudit.issues.length)}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Traffic & Views */}
        <TabsContent value="traffic" className="space-y-5">
          <div className="grid gap-4 lg:grid-cols-3">
            <Surface variant="raised" className="space-y-3 p-4 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                <h2 className="font-display text-sm font-bold text-ink">
                  {text("روند بازدید ۱۴ روز گذشته", "14-Day View Trend")}
                </h2>
                <div className="flex flex-wrap gap-2 text-xs text-ink-soft">
                  <span>{text("دستورپخت:", "Recipes:")} {num(viewsByType.recipe)}</span>
                  <span>·</span>
                  <span>{text("مقاله:", "Articles:")} {num(viewsByType.article)}</span>
                  <span>·</span>
                  <span>{text("محصول:", "Products:")} {num(viewsByType.product)}</span>
                  <span>·</span>
                  <span>{text("پروفایل کریتور:", "Creators:")} {num(viewsByType.creator)}</span>
                </div>
              </div>
              <div className="flex h-36 items-end gap-1.5 pt-2">
                {dailySeries.map((day) => {
                  const pct = Math.max(4, Math.round((day.views / maxDailyViews) * 100));
                  return (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.views} views (${day.uniqueVisitors} unique)`}
                      className="group flex flex-1 flex-col items-center gap-1"
                    >
                      <span dir="ltr" className="font-mono text-[9px] text-ink-soft opacity-0 transition-opacity group-hover:opacity-100">
                        {day.views}
                      </span>
                      <div className="flex h-24 w-full items-end rounded-base bg-surface-dim p-0.5">
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full rounded-[2px] bg-brand-deep transition-all group-hover:bg-mustard"
                        />
                      </div>
                      <span dir="ltr" className="font-mono text-[8px] text-ink-soft">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Surface>

            <Surface variant="raised" className="space-y-3 p-4">
              <h2 className="border-b border-line pb-2.5 font-display text-sm font-bold text-ink">
                {text("منابع ورودی و ارجاع (۳۰ روز)", "Top Referrers (30d)")}
              </h2>
              {topReferrers.length === 0 ? (
                <AdminEmptyState message={text("هنوز داده ارجاعی ثبت نشده است.", "No referrer data recorded yet.")} />
              ) : (
                <ul className="divide-y divide-line text-xs">
                  {topReferrers.map((ref) => (
                    <li key={ref.domain} className="flex items-center justify-between gap-2 py-2">
                      <span dir="ltr" className="truncate font-mono font-semibold text-ink">
                        {ref.domain}
                      </span>
                      <Badge variant="muted" size="xs" className="tabular-nums">
                        {num(ref.count)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Surface>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Top Recipes */}
            <Surface variant="raised" className="overflow-hidden">
              <div className="flex items-center justify-between border-b-2 border-border bg-surface-dim px-4 py-3">
                <h3 className="font-display text-sm font-bold">{text("پربازدیدترین دستورها", "Top Recipes")}</h3>
                <Link href="/admin/recipes" className="font-body text-xs text-brand-deep hover:underline">
                  {text("همه", "All")}
                </Link>
              </div>
              <ul className="divide-y divide-line">
                {topRecipes.map((r, idx) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <Link href={`/admin/recipes/${encodeURIComponent(r.slug)}/edit`} className="min-w-0 flex-1 truncate font-semibold text-ink hover:text-brand-deep">
                      {num(idx + 1)}. {isFa ? r.titleFa : r.titleEn}
                    </Link>
                    <span className="shrink-0 font-mono text-[11px] text-ink-soft">
                      {num(r.views)} {text("بازدید", "v")} · {num(r.favorites)} ♥
                    </span>
                  </li>
                ))}
              </ul>
            </Surface>

            {/* Top Articles */}
            <Surface variant="raised" className="overflow-hidden">
              <div className="flex items-center justify-between border-b-2 border-border bg-surface-dim px-4 py-3">
                <h3 className="font-display text-sm font-bold">{text("پربازدیدترین مقاله‌ها", "Top Articles")}</h3>
                <Link href="/admin/articles" className="font-body text-xs text-brand-deep hover:underline">
                  {text("همه", "All")}
                </Link>
              </div>
              <ul className="divide-y divide-line">
                {topArticles.map((a, idx) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <Link href={`/admin/articles/${encodeURIComponent(a.id)}/edit`} className="min-w-0 flex-1 truncate font-semibold text-ink hover:text-brand-deep">
                      {num(idx + 1)}. {isFa ? a.titleFa : a.titleEn}
                    </Link>
                    <span className="shrink-0 font-mono text-[11px] text-ink-soft">
                      {num(a.views)} {text("بازدید", "views")}
                    </span>
                  </li>
                ))}
              </ul>
            </Surface>

            {/* Top Products */}
            <Surface variant="raised" className="overflow-hidden">
              <div className="flex items-center justify-between border-b-2 border-border bg-surface-dim px-4 py-3">
                <h3 className="font-display text-sm font-bold">{text("پربازدیدترین محصولات", "Top Products")}</h3>
                <Link href="/admin/products" className="font-body text-xs text-brand-deep hover:underline">
                  {text("همه", "All")}
                </Link>
              </div>
              <ul className="divide-y divide-line">
                {topProducts.map((p, idx) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/products/${encodeURIComponent(p.id)}/edit`} className="block truncate font-semibold text-ink hover:text-brand-deep">
                        {num(idx + 1)}. {isFa ? p.nameFa : p.nameEn}
                      </Link>
                      {p.partnerName && (
                        <span className="text-[10px] text-brand-deep">{p.partnerName}</span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-ink-soft">
                      {num(p.views)} {text("بازدید", "views")}
                    </span>
                  </li>
                ))}
              </ul>
            </Surface>
          </div>
        </TabsContent>

        {/* Tab 2: Clicks & Engagement */}
        <TabsContent value="clicks" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Surface variant="raised" className="p-4">
              <p className="font-body text-xs font-bold text-ink-soft">{text("کلیک کمپین‌های تبلیغاتی", "Ad Campaign Clicks")}</p>
              <p className="mt-2 font-display text-2xl font-bold">{num(summary.adClicksTotal)}</p>
              <Link href="/admin/ads" className="mt-2 inline-block font-body text-xs text-brand-deep hover:underline">
                {text("مدیریت بنرها و کمپین‌ها ←", "Manage ads & banners →")}
              </Link>
            </Surface>
            <Surface variant="raised" className="p-4">
              <p className="font-body text-xs font-bold text-ink-soft">{text("دیدگاه‌های ثبت‌شده", "Comments Status")}</p>
              <p className="mt-2 font-display text-2xl font-bold">
                {num(summary.publishedComments)} {text("منتشرشده", "live")}
              </p>
              <p className="mt-1 font-body text-xs text-ink-soft">
                {num(summary.hiddenComments)} {text("مخفی / نیازمند بررسی", "hidden / pending")}
              </p>
            </Surface>
            <Surface variant="raised" className="p-4">
              <p className="font-body text-xs font-bold text-ink-soft">{text("رشد کاربران و سفارش‌ها", "Users & Orders")}</p>
              <p className="mt-2 font-display text-2xl font-bold">{num(summary.usersTotal)} {text("کاربر", "users")}</p>
              <p className="mt-1 font-body text-xs text-ink-soft">
                +{num(summary.newUsers30d)} {text("در ۳۰ روز اخیر", "in last 30d")} · {num(summary.ordersTotal)} {text("سفارش", "orders")}
              </p>
            </Surface>
          </div>

          <Surface variant="raised" className="overflow-hidden">
            <div className="flex items-center justify-between border-b-2 border-border bg-surface-dim px-4 py-3">
              <h2 className="font-display text-sm font-bold">{text("آمار کلیک بنرها به تفکیک جایگاه", "Ad Campaign Click Performance")}</h2>
              <Button asChild variant="outline" size="xs" className="font-body text-xs font-bold">
                <Link href="/admin/ads">{text("مدیریت تبلیغات", "Ads manager")}</Link>
              </Button>
            </div>
            {adCampaigns.length === 0 ? (
              <div className="p-4">
                <AdminEmptyState message={text("هنوز کمپین تبلیغاتی ثبت نشده است.", "No ad campaigns created yet.")} />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {adCampaigns.map((ad) => (
                  <li key={ad.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink">{ad.title}</p>
                      <p dir="ltr" className="font-mono text-[10px] text-ink-soft">
                        slot: {ad.slot}{ad.sponsorName ? ` · sponsor: ${ad.sponsorName}` : ""}
                      </p>
                    </div>
                    <Badge variant={ad.active ? "success" : "muted"} size="xs" className="font-body">
                      {ad.active ? text("فعال", "Active") : text("غیرفعال", "Inactive")}
                    </Badge>
                    <span className="font-mono text-sm font-bold text-brand-deep">
                      {num(ad.clickCount)} {text("کلیک", "clicks")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        </TabsContent>

        {/* Tab 3: SEO Health Audit */}
        <TabsContent value="seo" className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Surface variant="raised" className="p-4">
              <p className="font-body text-xs font-bold text-ink-soft">{text("بدون Meta Title فارسی", "Missing Meta Title")}</p>
              <p className="mt-2 font-display text-2xl font-bold text-brand-deep">{num(seoAudit.missingMetaTitle)}</p>
            </Surface>
            <Surface variant="raised" className="p-4">
              <p className="font-body text-xs font-bold text-ink-soft">{text("بدون Meta Description", "Missing Meta Description")}</p>
              <p className="mt-2 font-display text-2xl font-bold text-brand-deep">{num(seoAudit.missingMetaDesc)}</p>
            </Surface>
            <Surface variant="raised" className="p-4">
              <p className="font-body text-xs font-bold text-ink-soft">{text("بدون تصویر اختصاصی / پیش‌فرض", "Missing Cover Image")}</p>
              <p className="mt-2 font-display text-2xl font-bold text-brand-deep">{num(seoAudit.missingCoverImage)}</p>
            </Surface>
            <Surface variant="raised" className="p-4">
              <p className="font-body text-xs font-bold text-ink-soft">{text("بدون عنوان انگلیسی", "Missing English Title")}</p>
              <p className="mt-2 font-display text-2xl font-bold">{num(seoAudit.missingEnglishTitle)}</p>
            </Surface>
          </div>

          <Surface variant="raised" className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-border bg-surface-dim px-4 py-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-brand-deep" aria-hidden />
                <h2 className="font-display text-sm font-bold">
                  {text("صفحه‌های دارای نقص سئو (آماده اصلاح مستقیم)", "Published Pages Missing SEO Fields")}
                </h2>
              </div>
              <Badge variant={summary.seoScorePct >= 80 ? "success" : "mustard"} size="xs" className="font-body">
                {text("امتیاز کل سئو:", "SEO Score:")} {num(summary.seoScorePct)}%
              </Badge>
            </div>
            {seoAudit.issues.length === 0 ? (
              <div className="p-4">
                <AdminEmptyState message={text("تمام صفحه‌های منتشرشده متادیتای کامل سئو دارند ✓", "All published pages have complete SEO metadata ✓")} />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {seoAudit.issues.map((issue) => (
                  <li key={`${issue.kind}:${issue.slug}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="muted" size="xs" className="font-body">
                          {isFa ? KIND_LABEL[issue.kind].fa : KIND_LABEL[issue.kind].en}
                        </Badge>
                        <span className="truncate font-semibold text-ink">{issue.titleFa}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {issue.missing.map((field) => (
                          <Badge key={field} variant="brand" size="xs" className="font-body">
                            {isFa ? SEO_FIELD_LABEL[field].fa : SEO_FIELD_LABEL[field].en}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Button asChild variant="outline" size="xs" className="shrink-0 font-body text-xs font-bold">
                      <Link href={issue.editHref}>
                        {text("اصلاح سئو", "Fix SEO")}
                      </Link>
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Surface>
        </TabsContent>
      </Tabs>
    </div>
  );
}
