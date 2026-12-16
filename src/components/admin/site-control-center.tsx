"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Crown,
  Handshake,
  LayoutGrid,
  ListVideo,
  Megaphone,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Users,
  Wand2,
  Wrench,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/context/language-context";
import { useToast } from "@/hooks/use-toast";
import { SeasonalThemeAdmin } from "@/components/admin/seasonal-theme-admin";
import { OccasionDiscoveryAdmin } from "@/components/admin/occasion-discovery-admin";
import type { TagWithUsage } from "@/lib/repositories/taxonomy";
import { getSeasonalThemeMeta, type SeasonalThemeId } from "@/lib/seasonal-themes";
import {
  DEFAULT_SITE_CONFIG,
  announcementToneValues,
  type AnnouncementTone,
  type SiteConfig,
} from "@/lib/site-config";

const SHORTCUTS = [
  { href: "/admin/tools", fa: "ابزارها و محاسبه‌گرها", en: "Tools & Calculators", descFa: "تعیین رایگان یا اشتراکی و وضعیت فعال هر ابزار", descEn: "Set free/member tier, active state and homepage display", Icon: Wrench },
  { href: "/admin/ads", fa: "تبلیغات و بنرها", en: "Ads & Banners", descFa: "مدیریت بنرهای بالای صفحه و سایدبار", descEn: "Manage top banners and sidebar ad placements", Icon: Megaphone },
  { href: "/admin/playlists", fa: "پلی‌لیست‌ها", en: "Playlists", descFa: "ساخت مجموعه‌های غذایی و کیت‌های خرید", descEn: "Curate food collections and shoppable kits", Icon: ListVideo },
  { href: "/admin/club", fa: "بایت کلاب و اشتراک", en: "Club Policy", descFa: "مدیریت عضویت، طرح‌ها و دسترسی کلاب", descEn: "Manage membership tiers, plans and feature rollout", Icon: Crown },
  { href: "/admin/users", fa: "کاربران و نقش‌ها", en: "Users & Roles", descFa: "ساخت و مدیریت اکانت کریتور، ادیتور و کاربر", descEn: "Manage creator, editor and user accounts", Icon: Users },
  { href: "/admin/partners", fa: "همکاران تجاری", en: "Partners", descFa: "بررسی درخواست فروشنده‌ها و نرخ کمیسیون", descEn: "Review vendor applications and commission rates", Icon: Handshake },
  { href: "/admin/media", fa: "رسانه‌ها و تصاویر", en: "Media Library", descFa: "آپلود و مدیریت تصاویر سایت و بنرها", descEn: "Upload and organize site images and banners", Icon: Wand2 },
] as const;

const ROLE_PANEL_PREVIEWS = [
  { href: "/creator/panel", fa: "پیش‌نمایش پنل کریتور", en: "Preview Creator Panel" },
  { href: "/partner/panel", fa: "پیش‌نمایش پنل همکار", en: "Preview Partner Panel" },
  { href: "/me", fa: "پیش‌نمایش پنل کاربر", en: "Preview User Panel" },
] as const;

export interface HeroCurationCandidates {
  recipes: Array<{ slug: string; titleFa: string; titleEn: string; views: number; featured: boolean }>;
  articles: Array<{ slug: string; titleFa: string; titleEn: string; views: number }>;
}

const AUTO_SLOT = "__auto__";

export function SiteControlCenter({
  initialConfig,
  heroCandidates,
  adminTags = [],
}: {
  initialConfig: SiteConfig;
  heroCandidates?: HeroCurationCandidates;
  adminTags?: TagWithUsage[];
}) {
  const { isFa } = useLanguage();
  const { toast } = useToast();
  const text = (fa: string, en: string) => (isFa ? fa : en);

  const [config, setConfig] = useState<SiteConfig>(initialConfig);
  const [chipsFaText, setChipsFaText] = useState(initialConfig.hero.quickChipsFa.join("، "));
  const [chipsEnText, setChipsEnText] = useState(initialConfig.hero.quickChipsEn.join(", "));
  const [heroFilter, setHeroFilter] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredHeroRecipes = (heroCandidates?.recipes ?? []).filter((r) => {
    const q = heroFilter.trim().toLowerCase();
    if (!q || r.slug === config.hero.featuredRecipeSlug) return true;
    return `${r.titleFa} ${r.titleEn} ${r.slug}`.toLowerCase().includes(q);
  });

  const splitChips = (raw: string) =>
    raw
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

  const mosaicSlotValue = (index: number): string => config.hero.mosaicItems[index] || AUTO_SLOT;
  const setMosaicSlot = (index: number, value: string) => {
    setConfig((c) => {
      const nextSlots = [0, 1, 2, 3].map((i) => (i === index ? (value === AUTO_SLOT ? "" : value) : (c.hero.mosaicItems[i] ?? "")));
      return {
        ...c,
        hero: {
          ...c.hero,
          mosaicItems: nextSlots.filter(Boolean),
        },
      };
    });
  };

  async function save(nextOverride?: SiteConfig) {
    setSaving(true);
    try {
      const target = nextOverride ?? {
        ...config,
        hero: {
          ...config.hero,
          quickChipsFa: splitChips(chipsFaText),
          quickChipsEn: splitChips(chipsEnText),
        },
      };
      const res = await fetch("/api/admin/settings/site", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(target),
      });
      if (!res.ok) {
        throw new Error(
          text(
            "مقادیر را بررسی کن (لینک‌ها باید از مسیر سایت با / یا https:// شروع شوند).",
            "Check inputs (links must start with / or https://).",
          ),
        );
      }
      const data = (await res.json()) as { config: SiteConfig };
      setConfig(data.config);
      setChipsFaText(data.config.hero.quickChipsFa.join("، "));
      setChipsEnText(data.config.hero.quickChipsEn.join(", "));
      toast({
        title: text("تنظیمات سایت ذخیره و روی سایت اعمال شد.", "Site configuration saved and applied live."),
      });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : text("ذخیره تنظیمات ناموفق بود.", "Could not save settings."),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function quickSwitchSeasonalTheme(themeId: SeasonalThemeId) {
    const nextConfig: SiteConfig = {
      ...config,
      hero: {
        ...config.hero,
        quickChipsFa: splitChips(chipsFaText),
        quickChipsEn: splitChips(chipsEnText),
      },
      seasonal: {
        ...config.seasonal,
        theme: themeId,
      },
    };
    setConfig(nextConfig);
    await save(nextConfig);
    const meta = getSeasonalThemeMeta(themeId);
    toast({
      title:
        themeId === "none"
          ? text("تم سایت به حالت کلاسیک بایت بازگشت.", "Site returned to classic BYTE look.")
          : text(`لباس مناسبتی «${meta.nameFa}» فعال شد!`, `Activated "${meta.nameEn}" theme!`),
    });
  }

  return (
    <div dir={isFa ? "rtl" : "ltr"} className="space-y-6">
      <SeasonalThemeAdmin
        seasonal={config.seasonal}
        saving={saving}
        onChange={(seasonal) => setConfig((c) => ({ ...c, seasonal }))}
        onQuickActivate={(themeId) => void quickSwitchSeasonalTheme(themeId)}
        onSaveDetails={() => void save()}
      />

      {/* Quick No-Code Shortcuts */}
      <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 border-b-2 border-line pb-3">
          <div className="flex items-center gap-2">
            <LayoutGrid className="size-4 text-brand-deep" aria-hidden />
            <h2 className="font-display text-base font-bold sm:text-lg">
              {text("دسترسی سریع مدیریت بدون کدنویسی", "Quick No-Code Site Controls")}
            </h2>
          </div>
          <Badge variant="mustard" size="xs">{text("فقط مدیر اصلی", "ADMIN ONLY")}</Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SHORTCUTS.map((item) => {
            const Icon = item.Icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="group flex items-start gap-3 rounded-base border-2 border-border bg-cream p-3 transition-colors hover:bg-mustard/20"
              >
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-base border border-border bg-surface text-brand-deep">
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-ink group-hover:text-brand-deep">
                    {isFa ? item.fa : item.en}
                  </p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-soft">{isFa ? item.descFa : item.descEn}</p>
                </div>
              </Link>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t-2 border-line pt-3">
          <span className="font-body text-xs font-bold text-ink-soft">
            {text("مشاهده پنل‌های اختصاصی نقش‌ها:", "Preview dedicated role panels:")}
          </span>
          {ROLE_PANEL_PREVIEWS.map((panel) => (
            <Link
              key={panel.href}
              href={panel.href}
              className="rounded-base border-2 border-border bg-surface px-2.5 py-1 font-body text-xs font-bold text-ink hover:bg-mustard"
            >
              {isFa ? panel.fa : panel.en}
            </Link>
          ))}
        </div>
      </Surface>

      {/* Occasion Spotlight Row & Occasions/Cuisines Discovery Manager */}
      <OccasionDiscoveryAdmin
        config={config}
        setConfig={setConfig}
        saving={saving}
        onSave={() => save()}
        initialTags={adminTags}
      />

      {/* Top Announcement Ribbon */}
      <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
          <div>
            <h2 className="font-display text-base font-bold sm:text-lg">
              {text("نوار اطلاع‌رسانی بالای هدر", "Top Announcement Ribbon")}
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              {text(
                "برای تخفیف‌ها، اطلاعیه مهم یا معرفی کمپین بدون تغییر کد در بالای کل سایت نمایش دهید.",
                "Display a clickable announcement strip above the site header.",
              )}
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 font-mono text-xs font-bold">
            <Switch
              checked={config.announcement.enabled}
              onCheckedChange={(enabled) =>
                setConfig((c) => ({ ...c, announcement: { ...c.announcement, enabled } }))
              }
            />
            <span>{text("نمایش نوار", "Enable bar")}</span>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase tracking-wider">
            {text("متن نوار (فارسی)", "Announcement text (FA)")}
            <Input
              dir="rtl"
              value={config.announcement.textFa}
              onChange={(e) =>
                setConfig((c) => ({ ...c, announcement: { ...c.announcement, textFa: e.target.value } }))
              }
              placeholder={text("مثلاً: ارسال رایگان پیشتاز برای سفارش‌های بالای ۲ میلیون تومان", "Announcement in Persian…")}
              maxLength={160}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase tracking-wider">
            {text("متن نوار (انگلیسی)", "Announcement text (EN)")}
            <Input
              dir="ltr"
              value={config.announcement.textEn}
              onChange={(e) =>
                setConfig((c) => ({ ...c, announcement: { ...c.announcement, textEn: e.target.value } }))
              }
              placeholder="e.g. Free shipping over 2M Toman"
              maxLength={160}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase tracking-wider">
            {text("لینک کلیک (اختیاری)", "Click link URL (optional)")}
            <Input
              dir="ltr"
              value={config.announcement.href}
              onChange={(e) =>
                setConfig((c) => ({ ...c, announcement: { ...c.announcement, href: e.target.value } }))
              }
              placeholder="/shop or https://..."
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase tracking-wider">
            {text("رنگ پس‌زمینه نوار", "Ribbon tone")}
            <Select
              value={config.announcement.tone}
              onValueChange={(tone) =>
                setConfig((c) => ({ ...c, announcement: { ...c.announcement, tone: tone as AnnouncementTone } }))
              }
            >
              <SelectTrigger className="bg-cream text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {announcementToneValues.map((tVal) => (
                  <SelectItem key={tVal} value={tVal}>
                    {tVal}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>
      </Surface>

      {/* Hero Copy & Homepage Sections Visibility */}
      <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
        <div className="flex items-center gap-2 border-b-2 border-line pb-3">
          <SlidersHorizontal className="size-4 text-brand-deep" aria-hidden />
          <div>
            <h2 className="font-display text-base font-bold sm:text-lg">
              {text("متن هیروی صفحه اصلی و کنترل نمایش بخش‌ها", "Homepage Hero & Section Toggles")}
            </h2>
            <p className="mt-0.5 text-xs text-ink-soft">
              {text(
                "هر فیلد متنی را خالی بگذارید تا متن پیش‌فرض سایت استفاده شود.",
                "Leave any text field empty to use BYTE’s built-in copy.",
              )}
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("تیتر کوچک بالای هیرو (فارسی)", "Hero kicker (FA)")}
            <Input
              dir="rtl"
              value={config.hero.kickerFa}
              onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, kickerFa: e.target.value } }))}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("تیتر کوچک بالای هیرو (انگلیسی)", "Hero kicker (EN)")}
            <Input
              dir="ltr"
              value={config.hero.kickerEn}
              onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, kickerEn: e.target.value } }))}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("تیتر اصلی صفحه اول (فارسی)", "Hero title (FA)")}
            <Input
              dir="rtl"
              value={config.hero.titleFa}
              onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, titleFa: e.target.value } }))}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("تیتر اصلی صفحه اول (انگلیسی)", "Hero title (EN)")}
            <Input
              dir="ltr"
              value={config.hero.titleEn}
              onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, titleEn: e.target.value } }))}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("توضیح زیر تیتر (فارسی)", "Hero subtitle (FA)")}
            <Textarea
              dir="rtl"
              rows={2}
              value={config.hero.subFa}
              onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, subFa: e.target.value } }))}
              className="bg-cream"
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("توضیح زیر تیتر (انگلیسی)", "Hero subtitle (EN)")}
            <Textarea
              dir="ltr"
              rows={2}
              value={config.hero.subEn}
              onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, subEn: e.target.value } }))}
              className="bg-cream"
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("کلمات جست‌وجوی سریع فارسی (با ویرگول جدا کنید)", "Quick search chips FA (comma-separated)")}
            <Input dir="rtl" value={chipsFaText} onChange={(e) => setChipsFaText(e.target.value)} placeholder="نان، پیتزا، اسپرسو، مرغ" />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("کلمات جست‌وجوی سریع انگلیسی", "Quick search chips EN (comma-separated)")}
            <Input dir="ltr" value={chipsEnText} onChange={(e) => setChipsEnText(e.target.value)} placeholder="Bread, Pizza, Espresso, Chicken" />
          </label>
        </div>

        {/* Hero Spotlight & Mosaic Content Selection */}
        <div className="space-y-3 rounded-base border-2 border-border bg-cream p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div>
              <p className="font-display text-sm font-bold text-ink">
                {text("محتوای هیروی صفحه اصلی (اسپات‌لایت + ۴ کارت کنار)", "Homepage Hero Content Curation")}
              </p>
              <p className="text-xs text-ink-soft">
                {text(
                  "در حالت خودکار، پربازدیدترین و محبوب‌ترین محتوا انتخاب می‌شوند؛ در حالت دستی می‌توانید اسلات‌های هیرو را مشخص کنید.",
                  "Auto mode picks the most visited & favorited items; Manual mode pins your chosen hero items.",
                )}
              </p>
            </div>
            <Select
              value={config.hero.mode}
              onValueChange={(mode) =>
                setConfig((c) => ({ ...c, hero: { ...c.hero, mode: mode as "popular" | "manual" } }))
              }
            >
              <SelectTrigger className="w-full bg-surface text-xs sm:w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="popular">
                  {text("خودکار · بر اساس بازدید و محبوبیت", "Auto · Popularity & Views")}
                </SelectItem>
                <SelectItem value="manual">
                  {text("دستی · انتخاب مدیر", "Manual · Admin Pinned")}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
              {text("برچسب بالای بنر هیرو (فارسی)", "Hero banner badge (FA)")}
              <Input
                dir="rtl"
                value={config.hero.featuredBadgeFa}
                onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, featuredBadgeFa: e.target.value } }))}
                placeholder="رسپی برتر امروز"
                className="bg-surface text-xs"
              />
            </label>
            <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
              {text("برچسب بالای بنر هیرو (انگلیسی)", "Hero banner badge (EN)")}
              <Input
                dir="ltr"
                value={config.hero.featuredBadgeEn}
                onChange={(e) => setConfig((c) => ({ ...c, hero: { ...c.hero, featuredBadgeEn: e.target.value } }))}
                placeholder="Today's Top Recipe"
                className="bg-surface text-xs"
              />
            </label>
          </div>

          {heroCandidates && (
            <div className="space-y-3 border-t border-line pt-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 font-body text-xs font-bold">
                  {text("جست‌وجو در دستورها برای هیرو", "Filter recipes for hero")}
                  <Input
                    value={heroFilter}
                    onChange={(e) => setHeroFilter(e.target.value)}
                    placeholder={text("نام دستور فارسی یا انگلیسی…", "Filter by title or slug…")}
                    className="bg-surface text-xs"
                  />
                </label>
                <label className="space-y-1 font-body text-xs font-bold">
                  {text("رسپی منتخب بنر بزرگ بالای صفحه (Hero Recipe)", "Featured Hero Recipe (Full-width banner)")}
                  <Select
                    value={config.hero.featuredRecipeSlug || AUTO_SLOT}
                    onValueChange={(val) =>
                      setConfig((c) => {
                        const slug = val === AUTO_SLOT ? "" : val;
                        const nextMode = slug
                          ? "manual"
                          : c.hero.mosaicItems.length > 0
                            ? c.hero.mode
                            : "popular";
                        return {
                          ...c,
                          hero: { ...c.hero, mode: nextMode, featuredRecipeSlug: slug },
                        };
                      })
                    }
                  >
                    <SelectTrigger className="bg-surface text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={AUTO_SLOT}>
                        {text("انتخاب خودکار (#۱ پربازدید)", "Auto (#1 most popular)")}
                      </SelectItem>
                      {filteredHeroRecipes.map((r) => (
                        <SelectItem key={r.slug} value={r.slug}>
                          {isFa ? r.titleFa : r.titleEn} ({r.views.toLocaleString("en-US")} views)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>
              </div>

              {config.hero.mode === "manual" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((slotIdx) => (
                    <label key={slotIdx} className="space-y-1 font-body text-xs font-bold">
                      {text(`کارت موزاییک ${slotIdx + 1}`, `Mosaic tile ${slotIdx + 1}`)}
                      <Select
                        value={mosaicSlotValue(slotIdx)}
                        onValueChange={(val) => setMosaicSlot(slotIdx, val)}
                      >
                        <SelectTrigger className="bg-surface text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={AUTO_SLOT}>
                            {text("خودکار (پربازدید)", "Auto (popular)")}
                          </SelectItem>
                          {heroCandidates.recipes.map((r) => (
                            <SelectItem key={`recipe:${r.slug}`} value={`recipe:${r.slug}`}>
                              {text("دستور:", "Recipe:")} {isFa ? r.titleFa : r.titleEn} ({r.views})
                            </SelectItem>
                          ))}
                          {heroCandidates.articles.map((a) => (
                            <SelectItem key={`article:${a.slug}`} value={`article:${a.slug}`}>
                              {text("مقاله:", "Article:")} {isFa ? a.titleFa : a.titleEn} ({a.views})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border-t-2 border-line pt-4">
          <p className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            {text("بخش‌های قابل نمایش در صفحه اصلی", "Visible Homepage Sections")}
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                { key: "showMosaic", fa: "موزاییک ۴تایی کنار اسپات‌لایت", en: "Bento 4-tile Mosaic" },
                { key: "showPlaylists", fa: "قفسه مجموعه‌ها (پلی‌لیست)", en: "Curated Playlists Shelf" },
                { key: "showPortalFeed", fa: "فید پرتالی + سایدبار کناری", en: "Portal Feed & Sidebar" },
                { key: "showShop", fa: "بخش فروشگاه در صفحه اصلی", en: "Shop Showcase" },
                { key: "showTools", fa: "معرفی ابزارهای صفحه اصلی", en: "Tools Showcase" },
                { key: "showCreators", fa: "خالقان برتر پلاتینیوم", en: "Featured Creators" },
              ] as const
            ).map((item) => (
              <label
                key={item.key}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-base border-2 border-border bg-cream px-3 py-2.5 text-xs font-semibold"
              >
                <span>{isFa ? item.fa : item.en}</span>
                <Switch
                  size="sm"
                  checked={config.sections[item.key]}
                  onCheckedChange={(checked) =>
                    setConfig((c) => ({ ...c, sections: { ...c.sections, [item.key]: checked } }))
                  }
                />
              </label>
            ))}
          </div>
        </div>
      </Surface>

      {/* Footer & Social Links */}
      <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
        <div className="border-b-2 border-line pb-3">
          <h2 className="font-display text-base font-bold sm:text-lg">
            {text("فوتر، شبکه‌های اجتماعی و اطلاعات تماس", "Footer Tagline, Socials & Support")}
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("توضیح کوتاه فوتر (فارسی)", "Footer tagline (FA)")}
            <Input
              dir="rtl"
              value={config.footer.taglineFa}
              onChange={(e) => setConfig((c) => ({ ...c, footer: { ...c.footer, taglineFa: e.target.value } }))}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("توضیح کوتاه فوتر (انگلیسی)", "Footer tagline (EN)")}
            <Input
              dir="ltr"
              value={config.footer.taglineEn}
              onChange={(e) => setConfig((c) => ({ ...c, footer: { ...c.footer, taglineEn: e.target.value } }))}
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            Instagram URL
            <Input
              dir="ltr"
              value={config.footer.instagramUrl}
              onChange={(e) => setConfig((c) => ({ ...c, footer: { ...c.footer, instagramUrl: e.target.value } }))}
              placeholder="https://instagram.com/..."
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            Telegram URL
            <Input
              dir="ltr"
              value={config.footer.telegramUrl}
              onChange={(e) => setConfig((c) => ({ ...c, footer: { ...c.footer, telegramUrl: e.target.value } }))}
              placeholder="https://t.me/..."
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            YouTube URL
            <Input
              dir="ltr"
              value={config.footer.youtubeUrl}
              onChange={(e) => setConfig((c) => ({ ...c, footer: { ...c.footer, youtubeUrl: e.target.value } }))}
              placeholder="https://youtube.com/..."
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase">
            {text("ایمیل پشتیبانی", "Support Email")}
            <Input
              dir="ltr"
              type="email"
              value={config.footer.supportEmail}
              onChange={(e) => setConfig((c) => ({ ...c, footer: { ...c.footer, supportEmail: e.target.value } }))}
              placeholder="support@byte.food"
            />
          </label>
          <label className="space-y-1 font-mono text-[10px] font-bold uppercase sm:col-span-2">
            {text("تلفن پشتیبانی (اختیاری)", "Support Phone (optional)")}
            <Input
              dir="ltr"
              value={config.footer.supportPhone}
              onChange={(e) => setConfig((c) => ({ ...c, footer: { ...c.footer, supportPhone: e.target.value } }))}
              placeholder="021-..."
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-line pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => void save(DEFAULT_SITE_CONFIG)}
            className="gap-1.5 font-mono text-xs"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {text("بازگشت به پیش‌فرض", "Reset defaults")}
          </Button>
          <Button
            type="button"
            variant="success"
            size="sm"
            disabled={saving}
            onClick={() => void save()}
            className="gap-2 font-mono text-xs uppercase"
          >
            <Save className="size-4" aria-hidden />
            {saving ? text("در حال ذخیره…", "Saving…") : text("ذخیره تنظیمات سایت", "Save site configuration")}
          </Button>
        </div>
      </Surface>
    </div>
  );
}
