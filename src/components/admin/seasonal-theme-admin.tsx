"use client";

import { Check, Palette, RotateCcw, Save } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { SEASONAL_THEMES, type SeasonalThemeId } from "@/lib/seasonal-themes";
import type { SiteConfig } from "@/lib/site-config";

export function SeasonalThemeAdmin({
  seasonal,
  saving,
  onChange,
  onQuickActivate,
  onSaveDetails,
}: {
  seasonal: SiteConfig["seasonal"];
  saving: boolean;
  onChange: (next: SiteConfig["seasonal"]) => void;
  onQuickActivate: (themeId: SeasonalThemeId) => void;
  onSaveDetails: () => void;
}) {
  const { dir, isFa, text } = useAdminLang();

  return (
    <Surface variant="raised" dir={dir} className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink sm:text-lg">
            <Palette className="size-4 text-brand-deep" aria-hidden />
            {text("لباس مناسبتی و تم فصلی سایت (با یک کلیک)", "Seasonal Site Dress & One-Click Themes")}
          </h3>
          <p className="mt-0.5 text-xs text-ink-soft">
            {text(
              "روی هر مناسبت کلیک کنید تا بلافاصله پالت رنگ، نوار تبریک و افکت ظریف سایت در صفحه اصلی و کل سایت تغییر کند.",
              "Click any holiday or season card to switch the public palette, festive banner, and ambient motif in one click.",
            )}
          </p>
        </div>
        {seasonal.theme !== "none" && (
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={saving}
            onClick={() => onQuickActivate("none")}
            className="gap-1.5 font-body text-xs font-bold"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {text("بازگشت به حالت عادی", "Reset to Classic")}
          </Button>
        )}
      </div>

      {/* 1-click theme cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {SEASONAL_THEMES.map((meta) => {
          const active = seasonal.theme === meta.id;
          return (
            <button
              key={meta.id}
              type="button"
              disabled={saving}
              onClick={() => onQuickActivate(meta.id)}
              aria-pressed={active}
              className={`group flex flex-col justify-between gap-3 rounded-base border-2 p-3 text-start transition-all ${
                active
                  ? "border-border bg-mustard/20 shadow-hard-sm"
                  : "border-line bg-surface hover:border-border hover:bg-cream"
              }`}
            >
              <div className="flex w-full items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xl leading-none" aria-hidden>{meta.emoji}</span>
                  <div>
                    <p className="font-display text-sm font-bold text-ink">
                      {isFa ? meta.nameFa : meta.nameEn}
                    </p>
                  </div>
                </div>
                {active ? (
                  <Badge variant="success" size="xs" className="gap-1">
                    <Check className="size-3" aria-hidden />
                    {text("فعال", "Active")}
                  </Badge>
                ) : (
                  <span className="rounded-sm border border-line px-1.5 py-0.5 text-[10px] font-bold text-ink-soft group-hover:border-border group-hover:text-ink">
                    {text("فعال‌سازی", "Apply")}
                  </span>
                )}
              </div>

              <p className="text-xs leading-5 text-ink-soft">
                {isFa ? meta.descFa : meta.descEn}
              </p>

              <div className="flex items-center gap-1.5 pt-1">
                {meta.swatches.map((hex, i) => (
                  <span
                    key={i}
                    className="h-4 w-7 rounded-sm border border-border/50"
                    style={{ backgroundColor: hex }}
                    aria-hidden
                  />
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* Custom greeting & switches */}
      <div className="space-y-3 rounded-base border border-line bg-cream/60 p-3.5">
        <div className="flex flex-wrap items-center gap-6">
          <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
            <Switch
              checked={seasonal.showBanner}
              onCheckedChange={(showBanner) => onChange({ ...seasonal, showBanner })}
            />
            <span>{text("نمایش نوار تبریک بالای سایت", "Show festive top ribbon")}</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
            <Switch
              checked={seasonal.showEffects}
              onCheckedChange={(showEffects) => onChange({ ...seasonal, showEffects })}
            />
            <span>{text("نمایش افکت ظریف مناسبتی (پشت محتوا)", "Show subtle floating ambient motifs")}</span>
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="space-y-1 font-body text-xs font-bold">
            <span>{text("متن تبریک دلخواه فارسی (خالی = متن پیش‌فرض)", "Custom Greeting (FA)")}</span>
            <Input
              value={seasonal.customMessageFa}
              onChange={(e) => onChange({ ...seasonal, customMessageFa: e.target.value })}
              placeholder={text("اختیاری: پیام ویژه جشنواره…", "Optional custom FA text")}
            />
          </label>
          <label className="space-y-1 font-body text-xs font-bold">
            <span>{text("متن تبریک دلخواه انگلیسی", "Custom Greeting (EN)")}</span>
            <Input
              dir="ltr"
              value={seasonal.customMessageEn}
              onChange={(e) => onChange({ ...seasonal, customMessageEn: e.target.value })}
              placeholder="Optional custom EN greeting..."
            />
          </label>
          <label className="space-y-1 font-body text-xs font-bold">
            <span>{text("لینک دکمه نوار (اختیاری)", "Ribbon Link (optional)")}</span>
            <Input
              dir="ltr"
              value={seasonal.ctaHref}
              onChange={(e) => onChange({ ...seasonal, ctaHref: e.target.value })}
              placeholder="/playlists یا /shop"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <Button type="button" variant="outline" size="xs" disabled={saving} onClick={onSaveDetails} className="gap-1.5 font-body text-xs font-bold">
            <Save className="size-3.5" aria-hidden />
            {text("ذخیره تنظیمات متن و افکت مناسبت", "Save seasonal options")}
          </Button>
        </div>
      </div>
    </Surface>
  );
}
