"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  LockKeyhole,
  Save,
  Search,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { ClubFeaturePolicy, ClubFeatureStatus, ClubPolicyConfig, ClubTier } from "@/lib/club-policy";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import type { SiteConfig } from "@/lib/site-config";
import {
  CALCULATORS,
  CALCULATOR_CATEGORIES,
  type CalculatorCategoryKey,
  getCalculatorCategoryKey,
} from "@/lib/tools/calculator-registry";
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
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type ManagedToolEntry = {
  key: string;
  kind: "tool" | "feature";
  idCode: string;
  nameFa: string;
  nameEn: string;
  descFa: string;
  descEn: string;
  category: CalculatorCategoryKey | "professional";
  href: string;
};

const MANAGED_TOOLS: ManagedToolEntry[] = [
  ...CALCULATORS.map((calc) => ({
    key: calc.slug,
    kind: "tool" as const,
    idCode: calc.id,
    nameFa: calc.nameFa,
    nameEn: calc.nameEn,
    descFa: calc.descFa,
    descEn: calc.descEn,
    category: getCalculatorCategoryKey(calc),
    href: `/tools/${calc.slug}`,
  })),
  {
    key: "production-workbench",
    kind: "feature" as const,
    idCode: "PRO.STUDIO",
    nameFa: "کارگاه تولید، بازده و برآورد هزینه",
    nameEn: "Production, Yield & Costing Workshop",
    descFa: "محاسبه بهای تمام‌شده، مقیاس‌پذیری تولید و مدیریت پروژه‌های حرفه‌ای آشپزخانه و نانوایی.",
    descEn: "Batch scaling, ingredient costing and production yield workflow for bakeries and kitchens.",
    category: "professional",
    href: "/tools/production",
  },
];

const TIER_OPTIONS: Array<{ value: ClubTier; fa: string; en: string }> = [
  { value: "public", fa: "رایگان برای همه", en: "Free (Public)" },
  { value: "club", fa: "آزمایشگاه بایت (LAB)", en: "BYTE LAB (Club)" },
  { value: "pro", fa: "بایت حرفه‌ای (PRO)", en: "BYTE Pro" },
];

const STATUS_OPTIONS: Array<{ value: ClubFeatureStatus; fa: string; en: string }> = [
  { value: "active", fa: "فعال", en: "Active" },
  { value: "soon", fa: "به‌زودی", en: "Coming soon" },
  { value: "disabled", fa: "غیرفعال", en: "Disabled" },
];

export function AdminToolsClient({
  initialConfig,
  initialRevision,
  initialHasDraft,
  initialSiteConfig,
}: {
  initialConfig: ClubPolicyConfig;
  initialRevision: number;
  initialHasDraft: boolean;
  initialSiteConfig: SiteConfig;
}) {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [config, setConfig] = useState<ClubPolicyConfig>(initialConfig);
  const [revision, setRevision] = useState(initialRevision);
  const [hasDraft, setHasDraft] = useState(initialHasDraft);
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(initialSiteConfig);
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [savingTools, setSavingTools] = useState(false);
  const [savingHomeToggle, setSavingHomeToggle] = useState(false);

  const categoryLabelMap = useMemo(() => {
    const map = new Map<string, { fa: string; en: string }>();
    for (const c of CALCULATOR_CATEGORIES) {
      map.set(c.key, { fa: c.labelFa, en: c.labelEn });
    }
    return map;
  }, []);

  const readPolicy = (entry: ManagedToolEntry): ClubFeaturePolicy | undefined =>
    entry.kind === "tool" ? config.tools[entry.key] : config.features[entry.key];

  const patchPolicy = (entry: ManagedToolEntry, patch: Partial<ClubFeaturePolicy>) => {
    setConfig((prev) => {
      if (entry.kind === "tool") {
        const current = prev.tools[entry.key];
        if (!current) return prev;
        return {
          ...prev,
          tools: {
            ...prev.tools,
            [entry.key]: { ...current, ...patch },
          },
        };
      }
      const current = prev.features[entry.key];
      if (!current) return prev;
      return {
        ...prev,
        features: {
          ...prev.features,
          [entry.key]: { ...current, ...patch },
        },
      };
    });
  };

  const summary = useMemo(() => {
    let active = 0;
    let free = 0;
    let members = 0;
    for (const entry of MANAGED_TOOLS) {
      const policy = entry.kind === "tool" ? config.tools[entry.key] : config.features[entry.key];
      if (!policy) continue;
      if (policy.status === "active" && policy.usageEnabled) active += 1;
      if (policy.minAccessLevel === "public") free += 1;
      else members += 1;
    }
    return { total: MANAGED_TOOLS.length, active, free, members };
  }, [config]);

  const filteredTools = useMemo(() => {
    const term = query.trim().toLowerCase();
    return MANAGED_TOOLS.filter((entry) => {
      if (selectedCategory !== "all" && entry.category !== selectedCategory) return false;
      if (!term) return true;
      return `${entry.nameFa} ${entry.nameEn} ${entry.descFa} ${entry.descEn} ${entry.key} ${entry.idCode}`
        .toLowerCase()
        .includes(term);
    });
  }, [selectedCategory, query]);

  async function toggleToolsOnHome(checked: boolean) {
    setSavingHomeToggle(true);
    const nextSiteConfig: SiteConfig = {
      ...siteConfig,
      sections: {
        ...siteConfig.sections,
        showTools: checked,
      },
    };
    try {
      const res = await fetch("/api/admin/settings/site", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextSiteConfig),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        toast({
          title: text("به‌روزرسانی انجام نشد", "Update failed"),
          description: data?.error ?? text("خطا در ذخیره تنظیم صفحه اصلی", "Failed to save homepage toggle"),
          variant: "destructive",
        });
        return;
      }
      setSiteConfig(nextSiteConfig);
      toast({
        title: checked
          ? text("بخش ابزارها در صفحه اصلی روشن شد", "Tools section enabled on homepage")
          : text("بخش ابزارها در صفحه اصلی پنهان شد", "Tools section hidden on homepage"),
      });
    } catch {
      toast({ title: text("خطا در ارتباط با سرور", "Network error"), variant: "destructive" });
    } finally {
      setSavingHomeToggle(false);
    }
  }

  async function saveAndPublishTools() {
    setSavingTools(true);
    try {
      const draftRes = await fetch("/api/admin/club-policy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save-draft",
          expectedRevision: revision,
          config,
        }),
      });
      const draftJson = (await draftRes.json().catch(() => null)) as
        | { ok?: boolean; revision?: number; error?: string }
        | null;

      if (!draftRes.ok || !draftJson?.ok) {
        toast({
          title: text("ذخیره پیش‌نویس ناموفق بود", "Failed to save draft"),
          description:
            draftJson?.error === "club_policy_conflict"
              ? text("نسخه تنظیمات تغییر کرده است؛ صفحه را یک بار رفرش کنید.", "Policy version changed; please refresh the page.")
              : draftJson?.error ?? text("خطای نامشخص", "Unknown error"),
          variant: "destructive",
        });
        return;
      }

      const draftRevision = draftJson.revision ?? revision;
      const pubRes = await fetch("/api/admin/club-policy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish",
          expectedRevision: draftRevision,
        }),
      });
      const pubJson = (await pubRes.json().catch(() => null)) as
        | { ok?: boolean; revision?: number; error?: string }
        | null;

      if (!pubRes.ok || !pubJson?.ok) {
        setHasDraft(true);
        toast({
          title: text("انتشار سیاست ابزارها ناموفق بود", "Publish failed"),
          description: pubJson?.error ?? text("تغییرات در حالت پیش‌نویس ذخیره شدند.", "Saved in draft state."),
          variant: "destructive",
        });
        return;
      }

      setRevision(pubJson.revision ?? draftRevision + 1);
      setHasDraft(false);
      toast({
        title: text("تغییرات ابزارها منتشر شد", "Tool changes published"),
        description: text(
          "تنظیمات دسترسی و نمایش تمام ابزارها فوراً روی سایت اعمال شدند.",
          "Access tiers and visibility updates are now live.",
        ),
      });
    } catch {
      toast({ title: text("خطا در ارتباط با سرور", "Network error"), variant: "destructive" });
    } finally {
      setSavingTools(false);
    }
  }

  return (
    <div dir={dir} className="space-y-6">
      <header className="flex flex-col gap-4 border-b-2 border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-brand-deep" dir="ltr">
            BYTE LAB · TOOLS CONTROL
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold sm:text-3xl">
            {text("مدیریت ابزارها و محاسبه‌گرها", "Tools & Calculators Management")}
          </h1>
          <p className="mt-1 text-sm text-ink-soft">
            {text(
              "بدون کدنویسی تعیین کنید هر ماشین‌حساب رایگان باشد یا اشتراکی، در صفحه ابزارها و رسپی نمایش داده شود یا موقتاً روی «به‌زودی» بماند.",
              "Configure each tool's tier, active status, hub visibility and recipe suggestion without touching code.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm" className="gap-1.5 font-body text-xs font-bold">
            <Link href="/tools" target="_blank">
              <ExternalLink className="size-4" aria-hidden />
              {text("مشاهده صفحه ابزارها", "View /tools")}
            </Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="font-body text-xs font-bold">
            <Link href="/admin/club">{text("تنظیمات اشتراک کلاب", "Club policy")}</Link>
          </Button>
          <Button
            type="button"
            variant="mustard"
            size="sm"
            disabled={savingTools}
            onClick={() => void saveAndPublishTools()}
            className="gap-1.5 font-body text-xs font-bold"
          >
            <Save className="size-4" aria-hidden />
            {savingTools
              ? text("در حال انتشار...", "Publishing...")
              : text("ذخیره و انتشار تغییرات ابزارها", "Save & Publish Tool Changes")}
          </Button>
        </div>
      </header>

      {hasDraft && (
        <Surface variant="flat" className="border-2 border-mustard bg-mustard/15 px-4 py-3 text-xs font-semibold text-ink">
          {text(
            "یک پیش‌نویس منتشرنشده در سیاست بایت کلاب وجود دارد؛ با زدن «ذخیره و انتشار تغییرات ابزارها» تغییرات فعلی منتشر می‌شوند.",
            "An unpublished club policy draft exists; clicking Save & Publish applies your current edits live.",
          )}
        </Surface>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <Wrench className="size-4 text-ink" aria-hidden />
            {text("کل ابزارها", "Total tools")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold">{num(summary.total)}</p>
        </Surface>
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <CheckCircle2 className="size-4 text-leaf-deep" aria-hidden />
            {text("فعال و قابل استفاده", "Active & usable")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-leaf-deep">{num(summary.active)}</p>
        </Surface>
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <Sparkles className="size-4 text-mustard" aria-hidden />
            {text("رایگان برای همه", "Free tools")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold">{num(summary.free)}</p>
        </Surface>
        <Surface variant="raised" className="p-4">
          <p className="flex items-center gap-1.5 font-body text-xs font-semibold text-ink-soft">
            <LockKeyhole className="size-4 text-brand-deep" aria-hidden />
            {text("ویژه اعضای کلاب", "Member-only")}
          </p>
          <p className="mt-2 font-display text-3xl font-bold text-brand-deep">{num(summary.members)}</p>
        </Surface>
      </section>

      <Surface variant="raised" className="flex flex-wrap items-center justify-between gap-4 p-4">
        <div>
          <h2 className="font-display text-sm font-bold text-ink">
            {text("نمایش بخش ابزارها در صفحه اصلی سایت", "Show Tools Section on Homepage")}
          </h2>
          <p className="mt-1 text-xs text-ink-soft">
            {text(
              "این گزینه مستقل است و بلافاصله بخش معرفی آزمایشگاه ابزارها را در صفحه نخست روشن یا خاموش می‌کند.",
              "Toggles the BYTE LAB tools spotlight strip on the public homepage immediately.",
            )}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="font-body text-xs font-semibold text-ink-soft">
            {siteConfig.sections.showTools
              ? text("روشن در صفحه اول", "Visible on homepage")
              : text("پنهان در صفحه اول", "Hidden on homepage")}
          </span>
          <Switch
            checked={siteConfig.sections.showTools}
            disabled={savingHomeToggle}
            onCheckedChange={(checked) => void toggleToolsOnHome(checked)}
            aria-label={text("نمایش بخش ابزارها در صفحه اصلی", "Show tools section on homepage")}
          />
        </div>
      </Surface>

      <Surface variant="flat" className="space-y-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-soft" aria-hidden />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={text("جستجوی نام ابزار یا کد (مثل پیتزا، قهوه، دما...)", "Search tool name, slug or code...")}
              className="ps-9"
            />
          </div>
          <span className="font-body text-xs text-ink-soft">
            {text(
              `نمایش ${num(filteredTools.length)} از ${num(MANAGED_TOOLS.length)} ابزار`,
              `Showing ${filteredTools.length} of ${MANAGED_TOOLS.length} tools`,
            )}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={cn(
              "min-h-8 rounded-base border-2 px-3 py-1 font-body text-xs font-bold",
              selectedCategory === "all"
                ? "border-border bg-mustard text-ink-on-accent"
                : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink",
            )}
          >
            {text("همه دسته‌ها", "All categories")}
          </button>
          {CALCULATOR_CATEGORIES.map((category) => (
            <button
              key={category.key}
              type="button"
              onClick={() => setSelectedCategory(category.key)}
              className={cn(
                "min-h-8 rounded-base border-2 px-3 py-1 font-body text-xs font-bold",
                selectedCategory === category.key
                  ? "border-border bg-mustard text-ink-on-accent"
                  : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink",
              )}
            >
              {isFa ? category.labelFa : category.labelEn}
            </button>
          ))}
        </div>
      </Surface>

      <div className="grid gap-4 md:grid-cols-2">
        {filteredTools.map((entry) => {
          const policy = readPolicy(entry);
          if (!policy) return null;
          const catPair = categoryLabelMap.get(entry.category);
          return (
            <Surface key={entry.key} variant="raised" className="flex flex-col justify-between gap-4 p-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="muted" size="xs">
                        {catPair ? (isFa ? catPair.fa : catPair.en) : entry.category}
                      </Badge>
                      <span dir="ltr" className="font-mono text-[10px] font-bold text-ink-soft">
                        {entry.idCode}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-display text-base font-bold text-ink">
                      {isFa ? entry.nameFa : entry.nameEn}
                    </h3>
                  </div>
                  <Link
                    href={entry.href}
                    target="_blank"
                    className="inline-flex items-center gap-1 rounded-base border-2 border-line bg-cream px-2 py-1 font-body text-[11px] font-bold text-ink hover:border-border"
                  >
                    {text("باز کردن", "Open")}
                    <ExternalLink className="size-3" aria-hidden />
                  </Link>
                </div>
                <p className="text-xs leading-6 text-ink-soft">{isFa ? entry.descFa : entry.descEn}</p>
              </div>

              <div className="space-y-3 border-t-2 border-line pt-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label className="block font-body text-[11px] font-bold text-ink-soft">
                      {text("وضعیت ابزار", "Status")}
                    </label>
                    <Select
                      value={policy.status}
                      onValueChange={(value) =>
                        patchPolicy(entry, { status: value as ClubFeatureStatus })
                      }
                    >
                      <SelectTrigger className="h-9 bg-surface font-body text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className="font-body text-xs">
                            {isFa ? opt.fa : opt.en}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1">
                    <label className="block font-body text-[11px] font-bold text-ink-soft">
                      {text("سطح دسترسی", "Access tier")}
                    </label>
                    <Select
                      value={policy.minAccessLevel}
                      onValueChange={(value) =>
                        patchPolicy(entry, { minAccessLevel: value as ClubTier })
                      }
                    >
                      <SelectTrigger className="h-9 bg-surface font-body text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TIER_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value} className="font-body text-xs">
                            {isFa ? opt.fa : opt.en}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 rounded-base border border-line bg-cream px-3 py-2">
                  <label className="flex cursor-pointer items-center gap-2 font-body text-xs">
                    <Switch
                      checked={policy.usageEnabled}
                      onCheckedChange={(checked) => patchPolicy(entry, { usageEnabled: checked })}
                    />
                    <span>{text("امکان اجرا", "Allow usage")}</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-body text-xs">
                    <Switch
                      checked={policy.showInHub}
                      onCheckedChange={(checked) => patchPolicy(entry, { showInHub: checked })}
                    />
                    <span>{text("نمایش در لیست ابزارها", "Show in hub")}</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-body text-xs">
                    <Switch
                      checked={policy.showOnRecipe}
                      onCheckedChange={(checked) => patchPolicy(entry, { showOnRecipe: checked })}
                    />
                    <span>{text("پیشنهاد زیر رسپی", "Show on recipe")}</span>
                  </label>
                </div>

                {policy.minAccessLevel !== "public" && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      value={isFa ? policy.lockMessageFa : policy.lockMessageEn}
                      onChange={(e) =>
                        patchPolicy(
                          entry,
                          isFa ? { lockMessageFa: e.target.value } : { lockMessageEn: e.target.value },
                        )
                      }
                      placeholder={text("پیام قفل فارسی (برای غیرعضو)", "Lock message (EN)")}
                      className="h-9 text-xs"
                    />
                    <Input
                      value={isFa ? policy.ctaFa : policy.ctaEn}
                      onChange={(e) =>
                        patchPolicy(entry, isFa ? { ctaFa: e.target.value } : { ctaEn: e.target.value })
                      }
                      placeholder={text("متن دکمه عضویت", "CTA button label (EN)")}
                      className="h-9 text-xs"
                    />
                  </div>
                )}
              </div>
            </Surface>
          );
        })}
      </div>
    </div>
  );
}
