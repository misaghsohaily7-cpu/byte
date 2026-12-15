"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Flame, LockKeyhole, Save, Search } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import {
  getRecipeCalorieSetting,
  type HealthCalorieOverride,
  type HealthCalorieSetting,
  type NutritionPolicy,
} from "@/lib/nutrition-policy-shared";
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

export type AdminHealthRecipeRow = {
  id: string;
  slug: string;
  titleFa: string;
  titleEn: string;
  published: boolean;
};

type FilterTab = "all" | "default" | "free" | "pro" | "hidden";

export function NutritionAccessAdmin({
  initialPolicy,
  healthRecipes,
}: {
  initialPolicy: NutritionPolicy;
  healthRecipes: AdminHealthRecipeRow[];
}) {
  const { dir, isFa, text } = useAdminLang();
  const { toast } = useToast();
  const [policy, setPolicy] = useState<NutritionPolicy>(initialPolicy);
  const [savedPolicy, setSavedPolicy] = useState<NutritionPolicy>(initialPolicy);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<FilterTab>("all");
  const [saving, setSaving] = useState(false);

  const dirty = useMemo(
    () => JSON.stringify(policy) !== JSON.stringify(savedPolicy),
    [policy, savedPolicy],
  );

  const filteredRecipes = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return healthRecipes.filter((item) => {
      const setting: HealthCalorieSetting = policy.recipeOverrides[item.slug] ?? "default";
      if (tab !== "all" && setting !== tab) return false;
      if (!q) return true;
      return `${item.titleFa} ${item.titleEn} ${item.slug}`.toLocaleLowerCase().includes(q);
    });
  }, [healthRecipes, policy.recipeOverrides, query, tab]);

  function setRecipeSetting(slug: string, setting: HealthCalorieSetting) {
    setPolicy((prev) => {
      const nextOverrides = { ...prev.recipeOverrides };
      if (setting === "default") delete nextOverrides[slug];
      else nextOverrides[slug] = setting;
      return { ...prev, recipeOverrides: nextOverrides };
    });
  }

  async function onSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings/nutrition", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(policy),
      });
      if (!res.ok) {
        toast({
          title: text("ذخیره تنظیمات کالری ناموفق بود", "Failed to save calorie policy"),
          variant: "destructive",
        });
        return;
      }
      const data = (await res.json()) as { policy: NutritionPolicy };
      setPolicy(data.policy);
      setSavedPolicy(data.policy);
      toast({
        title: text("تنظیمات کالری‌شماری ذخیره شد", "Calorie settings saved"),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Surface variant="raised" className="space-y-4 p-4 sm:p-5" dir={dir}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-base border border-leaf-deep/30 bg-leaf/15 text-leaf-deep">
              <Flame className="size-4" aria-hidden />
            </span>
            <h2 className="font-display text-base font-bold text-ink">
              {text("کنترل کالری‌شماری بخش سلامتی", "Health Section Calorie Counter")}
            </h2>
            <Badge variant="solidLeaf" size="xs" className="font-body">
              {text("فقط بخش سلامتی", "Health vertical only")}
            </Badge>
          </div>
          <p className="text-xs leading-6 text-ink-soft">
            {text(
              "نمایش کالری و ارزش غذایی در سایر بخش‌ها غیرفعال است. در بخش سلامتی می‌توانید قانون پیش‌فرض و دسترسی هر دستور را جداگانه مشخص کنید.",
              "Calories are shown exclusively in the Health vertical. Set the default rule and per-recipe overrides here.",
            )}
          </p>
        </div>

        <Button
          type="button"
          variant={dirty ? "mustard" : "outline"}
          size="sm"
          disabled={!dirty || saving}
          onClick={onSave}
          className="gap-1.5 font-body text-xs font-bold"
        >
          <Save className="size-3.5" aria-hidden />
          <span>{saving ? text("در حال ذخیره…", "Saving…") : text("ذخیره تنظیمات کالری", "Save calorie policy")}</span>
        </Button>
      </div>

      {/* Default Health access rule */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-base border border-line bg-cream p-3.5">
        <div className="space-y-0.5">
          <p className="font-body text-xs font-bold text-ink">
            {text("قانون پیش‌فرض رسپی‌های سلامتی", "Default access for Health recipes")}
          </p>
          <p className="text-[11px] text-ink-soft">
            {text(
              "برای دستورهایی که تنظیم اختصاصی ندارند اعمال می‌شود.",
              "Applies to all Health recipes without a recipe-specific override.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={policy.defaultHealthAccess === "pro" ? "mustard" : "neutral"}
            onClick={() => setPolicy((p) => ({ ...p, defaultHealthAccess: "pro" }))}
            className="gap-1.5 font-body text-xs font-bold"
          >
            <LockKeyhole className="size-3.5" aria-hidden />
            {text("فقط اعضای پرو (پیش‌فرض)", "Pro members only")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={policy.defaultHealthAccess === "free" ? "mustard" : "neutral"}
            onClick={() => setPolicy((p) => ({ ...p, defaultHealthAccess: "free" }))}
            className="font-body text-xs font-bold"
          >
            {text("رایگان برای همه", "Free for everyone")}
          </Button>
        </div>
      </div>

      {/* Filter & search controls for per-recipe overrides */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative min-w-[14rem] flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-ink-soft"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={text("جست‌وجو در دستورهای سلامتی…", "Search Health recipes…")}
            className="h-10 bg-cream ps-9 font-body text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: "all", fa: "همه", en: "All" },
              { id: "default", fa: "پیش‌فرض", en: "Default" },
              { id: "free", fa: "رایگان", en: "Free" },
              { id: "pro", fa: "پرو", en: "Pro" },
              { id: "hidden", fa: "مخفی", en: "Hidden" },
            ] as const
          ).map((item) => (
            <Button
              key={item.id}
              type="button"
              size="xs"
              variant={tab === item.id ? "mustard" : "neutral"}
              onClick={() => setTab(item.id)}
              className="font-body text-xs font-bold"
            >
              {text(item.fa, item.en)}
            </Button>
          ))}
        </div>
      </div>

      {/* Health recipe rows */}
      {filteredRecipes.length === 0 ? (
        <p className="rounded-base border border-dashed border-line bg-cream px-4 py-6 text-center font-body text-xs text-ink-soft">
          {text("دستور سلامتی با این فیلتر پیدا نشد.", "No Health recipes match this filter.")}
        </p>
      ) : (
        <div className="max-h-96 divide-y divide-line overflow-y-auto rounded-base border border-line bg-cream">
          {filteredRecipes.map((item) => {
            const setting = getRecipeCalorieSetting(item.slug, policy);
            const effective: HealthCalorieOverride =
              setting === "default" ? policy.defaultHealthAccess : setting;
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/recipes/${item.id}/edit`}
                      className="truncate font-body text-xs font-bold text-ink hover:text-brand-deep hover:underline"
                    >
                      {isFa ? item.titleFa : item.titleEn || item.titleFa}
                    </Link>
                    {!item.published && (
                      <Badge variant="muted" size="xs">
                        {text("پیش‌نویس", "Draft")}
                      </Badge>
                    )}
                    <Badge
                      variant={
                        effective === "free"
                          ? "solidLeaf"
                          : effective === "hidden"
                            ? "outline"
                            : "mustard"
                      }
                      size="xs"
                    >
                      {effective === "free"
                        ? text("رایگان", "Free")
                        : effective === "hidden"
                          ? text("مخفی", "Hidden")
                          : text("فقط پرو", "Pro")}
                    </Badge>
                  </div>
                  <p dir="ltr" className="font-mono text-[10px] text-ink-soft">
                    {item.slug}
                  </p>
                </div>

                <div className="w-44 shrink-0">
                  <Select
                    dir={dir}
                    value={setting}
                    onValueChange={(value) =>
                      setRecipeSetting(item.slug, value as HealthCalorieSetting)
                    }
                  >
                    <SelectTrigger className="h-9 bg-surface font-body text-xs font-bold">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="font-body text-xs">
                      <SelectItem value="default">
                        {text(
                          `پیش‌فرض (${policy.defaultHealthAccess === "free" ? "رایگان" : "پرو"})`,
                          `Default (${policy.defaultHealthAccess})`,
                        )}
                      </SelectItem>
                      <SelectItem value="free">{text("رایگان برای همه", "Free for all")}</SelectItem>
                      <SelectItem value="pro">{text("فقط اعضای پرو", "Pro only")}</SelectItem>
                      <SelectItem value="hidden">{text("مخفی (بدون نمایش)", "Hidden")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Surface>
  );
}
