"use client";

import { useMemo, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import Link from "next/link";
import {
  CalendarHeart,
  Check,
  Globe2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Tags,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/context/language-context";
import { useToast } from "@/hooks/use-toast";
import {
  CURATED_CUISINES,
  CURATED_OCCASIONS,
  DEFAULT_HOME_OCCASION_SLUGS,
  DEFAULT_MENU_CUISINE_SLUGS,
  DEFAULT_MENU_OCCASION_SLUGS,
} from "@/lib/curated-discovery";
import { toPersianDigits } from "@/lib/design/numbers";
import type { TagWithUsage } from "@/lib/repositories/taxonomy";
import {
  announcementToneValues,
  type AnnouncementTone,
  type SiteConfig,
} from "@/lib/site-config";
import { cn } from "@/lib/utils";

interface DiscoveryTagOption {
  slug: string;
  nameFa: string;
  nameEn: string;
  group: string;
  recipeCount: number;
  dbId: string | null;
}

const NONE_TAG_SENTINEL = "__none__";
const OCCASION_GROUPS = new Set(["occasion", "meal-time", "season"]);

function formatNum(value: number, isFa: boolean): string {
  return isFa ? toPersianDigits(value.toLocaleString("en-US")) : value.toLocaleString("en-US");
}

function mergeOptions(
  dbTags: readonly TagWithUsage[],
  kind: "occasion" | "heritage",
): DiscoveryTagOption[] {
  const bySlug = new Map<string, DiscoveryTagOption>();

  if (kind === "occasion") {
    for (const preset of CURATED_OCCASIONS) {
      bySlug.set(preset.slug, {
        slug: preset.slug,
        nameFa: preset.fa,
        nameEn: preset.en,
        group: "occasion",
        recipeCount: 0,
        dbId: null,
      });
    }
    for (const tag of dbTags) {
      if (tag.group && OCCASION_GROUPS.has(tag.group)) {
        bySlug.set(tag.slug.toLowerCase(), {
          slug: tag.slug,
          nameFa: tag.nameFa,
          nameEn: tag.nameEn,
          group: tag.group,
          recipeCount: tag.usage.recipes,
          dbId: tag.id,
        });
      }
    }
  } else {
    for (const preset of CURATED_CUISINES) {
      bySlug.set(preset.slug, {
        slug: preset.slug,
        nameFa: preset.fa,
        nameEn: preset.en,
        group: "heritage",
        recipeCount: 0,
        dbId: null,
      });
    }
    for (const tag of dbTags) {
      if (tag.group === "heritage") {
        bySlug.set(tag.slug.toLowerCase(), {
          slug: tag.slug,
          nameFa: tag.nameFa,
          nameEn: tag.nameEn,
          group: "heritage",
          recipeCount: tag.usage.recipes,
          dbId: tag.id,
        });
      }
    }
  }

  return [...bySlug.values()].sort(
    (a, b) =>
      b.recipeCount - a.recipeCount ||
      Number(Boolean(b.dbId)) - Number(Boolean(a.dbId)) ||
      a.nameFa.localeCompare(b.nameFa, "fa"),
  );
}

export function OccasionDiscoveryAdmin({
  config,
  setConfig,
  saving,
  onSave,
  initialTags,
}: {
  config: SiteConfig;
  setConfig: Dispatch<SetStateAction<SiteConfig>>;
  saving: boolean;
  onSave: () => Promise<void>;
  initialTags: TagWithUsage[];
}) {
  const { isFa } = useLanguage();
  const { toast } = useToast();
  const text = (fa: string, en: string) => (isFa ? fa : en);

  const [tags, setTags] = useState<TagWithUsage[]>(initialTags);
  const [syncing, setSyncing] = useState(false);
  const [addingQuick, setAddingQuick] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newNameFa, setNewNameFa] = useState("");
  const [newNameEn, setNewNameEn] = useState("");
  const [newGroup, setNewGroup] = useState<"occasion" | "heritage">("occasion");

  const [editingTag, setEditingTag] = useState<{
    id: string;
    slug: string;
    nameFa: string;
    nameEn: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const occasionOptions = useMemo(() => mergeOptions(tags, "occasion"), [tags]);
  const cuisineOptions = useMemo(() => mergeOptions(tags, "heritage"), [tags]);

  const selectedSpotlightOption = useMemo(() => {
    const slug = config.occasionSpotlight.tagSlug.trim().toLowerCase();
    if (!slug) return null;
    const fromOccasions = occasionOptions.find((o) => o.slug.toLowerCase() === slug);
    if (fromOccasions) return fromOccasions;
    const fromAnyDbTag = tags.find((t) => t.slug.toLowerCase() === slug);
    if (fromAnyDbTag) {
      return {
        slug: fromAnyDbTag.slug,
        nameFa: fromAnyDbTag.nameFa,
        nameEn: fromAnyDbTag.nameEn,
        group: fromAnyDbTag.group ?? "occasion",
        recipeCount: fromAnyDbTag.usage.recipes,
        dbId: fromAnyDbTag.id,
      };
    }
    return {
      slug,
      nameFa: slug,
      nameEn: slug,
      group: "occasion",
      recipeCount: 0,
      dbId: null,
    };
  }, [config.occasionSpotlight.tagSlug, occasionOptions, tags]);

  async function refreshTags() {
    const res = await fetch("/api/admin/tags", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { tags?: TagWithUsage[] };
    if (Array.isArray(data.tags)) {
      setTags(data.tags);
    }
  }

  async function syncStandardTags() {
    setSyncing(true);
    try {
      const res = await fetch("/api/admin/tags/sync", { method: "POST" });
      if (!res.ok) throw new Error("sync_failed");
      const data = (await res.json()) as { created?: number; total?: number };
      await refreshTags();
      toast({
        title: text(
          `${formatNum(data.created ?? 0, true)} تگ جدید اضافه شد (${formatNum(data.total ?? 0, true)} تگ بررسی شد).`,
          `${data.created ?? 0} tags added (${data.total ?? 0} checked).`,
        ),
      });
    } catch {
      toast({
        title: text("همگام‌سازی تگ‌ها ناموفق بود.", "Could not sync standard tags."),
        variant: "destructive",
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleQuickAddTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newNameFa.trim()) return;
    setAddingQuick(true);
    try {
      const res = await fetch("/api/admin/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: newNameFa.trim(),
          nameEn: newNameEn.trim() || undefined,
          group: newGroup,
        }),
      });
      if (!res.ok) throw new Error("create_failed");
      setNewNameFa("");
      setNewNameEn("");
      setShowAddForm(false);
      await refreshTags();
      toast({
        title: text("مناسبت / ملیت جدید ساخته شد.", "New occasion/cuisine tag created."),
      });
    } catch {
      toast({
        title: text("ساخت برچسب ناموفق بود.", "Could not create tag."),
        variant: "destructive",
      });
    } finally {
      setAddingQuick(false);
    }
  }

  async function ensureSpotlightTagInDb() {
    if (!selectedSpotlightOption || selectedSpotlightOption.dbId) return;
    setAddingQuick(true);
    try {
      const res = await fetch("/api/admin/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: selectedSpotlightOption.nameFa,
          nameEn: selectedSpotlightOption.nameEn,
          slug: selectedSpotlightOption.slug,
          group: "occasion",
        }),
      });
      if (!res.ok) throw new Error("create_failed");
      await refreshTags();
      toast({
        title: text("این برچسب در دیتابیس ثبت شد.", "Tag saved to registry."),
      });
    } catch {
      toast({
        title: text("ثبت برچسب ناموفق بود.", "Could not register tag."),
        variant: "destructive",
      });
    } finally {
      setAddingQuick(false);
    }
  }

  async function saveInlineEdit() {
    if (!editingTag || !editingTag.nameFa.trim()) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/tags/${editingTag.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nameFa: editingTag.nameFa.trim(),
          nameEn: editingTag.nameEn.trim() || editingTag.nameFa.trim(),
        }),
      });
      if (!res.ok) throw new Error("update_failed");
      await refreshTags();
      setEditingTag(null);
      toast({ title: text("نام برچسب ویرایش شد.", "Tag updated.") });
    } catch {
      toast({
        title: text("ویرایش ناموفق بود.", "Update failed."),
        variant: "destructive",
      });
    } finally {
      setSavingEdit(false);
    }
  }

  function toggleSlugList(
    field: "homeOccasionSlugs" | "menuOccasionSlugs" | "menuCuisineSlugs",
    slug: string,
    maxCount: number,
  ) {
    setConfig((prev) => {
      const current = prev.discovery[field];
      const exists = current.includes(slug);
      if (exists) {
        return {
          ...prev,
          discovery: {
            ...prev.discovery,
            [field]: current.filter((item) => item !== slug),
          },
        };
      }
      if (current.length >= maxCount) {
        return prev;
      }
      return {
        ...prev,
        discovery: {
          ...prev.discovery,
          [field]: [...current, slug],
        },
      };
    });
  }

  const previewTitle =
    (isFa ? config.occasionSpotlight.titleFa : config.occasionSpotlight.titleEn).trim() ||
    (selectedSpotlightOption
      ? isFa
        ? `دستورهای ${selectedSpotlightOption.nameFa}`
        : `${selectedSpotlightOption.nameEn} Recipes`
      : text("مناسبت ویژه انتخاب نشده", "No occasion selected"));

  return (
    <div className="space-y-6">
      {/* Card 1: Featured Occasion Spotlight Row */}
      <Surface variant="raised" className="space-y-4 border-s-4 border-s-brand-deep p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-brand-deep" aria-hidden />
            <div>
              <h2 className="font-display text-base font-bold sm:text-lg">
                {text("نوار مناسبت ویژه (بالای بخش مناسبت‌ها)", "Featured Occasion Spotlight Row")}
              </h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                {text(
                  "هر مناسبت را انتخاب کنید تا دستورهای دارای همان تگ به‌طور خودکار در یک ردیف ویژه بالای بخش مناسبت‌ها نمایش داده شوند.",
                  "Pick any occasion tag to automatically showcase matching recipes in a spotlight row above Occasions.",
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-base border border-border bg-cream px-3 py-1.5 font-body text-xs font-bold">
              <Switch
                checked={config.occasionSpotlight.enabled}
                onCheckedChange={(enabled) =>
                  setConfig((c) => ({
                    ...c,
                    occasionSpotlight: { ...c.occasionSpotlight, enabled },
                  }))
                }
              />
              <span>{text("نمایش نوار ویژه", "Show spotlight row")}</span>
            </label>
            <Button
              type="button"
              size="sm"
              variant="success"
              disabled={saving}
              onClick={() => void onSave()}
              className="gap-1.5 font-body text-xs font-bold"
            >
              <Save className="size-3.5" aria-hidden />
              {saving ? text("در حال ذخیره…", "Saving…") : text("ذخیره", "Save")}
            </Button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 font-body text-xs font-bold sm:col-span-2 lg:col-span-1">
            {text("انتخاب برچسب مناسبت (تگ)", "Select Occasion Tag")}
            <Select
              dir={isFa ? "rtl" : "ltr"}
              value={config.occasionSpotlight.tagSlug || NONE_TAG_SENTINEL}
              onValueChange={(val) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: {
                    ...c.occasionSpotlight,
                    tagSlug: val === NONE_TAG_SENTINEL ? "" : val,
                  },
                }))
              }
            >
              <SelectTrigger className="bg-cream text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE_TAG_SENTINEL}>
                  {text("انتخاب کنید…", "Choose an occasion…")}
                </SelectItem>
                {occasionOptions.map((opt) => (
                  <SelectItem key={opt.slug} value={opt.slug}>
                    {isFa ? opt.nameFa : opt.nameEn} ({opt.slug}) ·{" "}
                    {formatNum(opt.recipeCount, isFa)} {text("دستور", "recipes")}
                    {!opt.dbId ? ` · ${text("آمادهٔ ثبت", "preset")}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <label className="space-y-1 font-body text-xs font-bold">
            {text("حداکثر تعداد کارت", "Max recipes shown")}
            <Select
              dir={isFa ? "rtl" : "ltr"}
              value={String(config.occasionSpotlight.maxItems || 6)}
              onValueChange={(val) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: {
                    ...c.occasionSpotlight,
                    maxItems: Number(val) || 6,
                  },
                }))
              }
            >
              <SelectTrigger className="bg-cream text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[3, 4, 6, 9, 12].map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    {formatNum(count, isFa)} {text("دستور", "recipes")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          <label className="space-y-1 font-body text-xs font-bold">
            {text("رنگ نوار و برچسب", "Spotlight tone")}
            <Select
              dir={isFa ? "rtl" : "ltr"}
              value={config.occasionSpotlight.tone}
              onValueChange={(tone) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: {
                    ...c.occasionSpotlight,
                    tone: tone as AnnouncementTone,
                  },
                }))
              }
            >
              <SelectTrigger className="bg-cream text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {announcementToneValues.map((tone) => (
                  <SelectItem key={tone} value={tone}>
                    {tone}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>

        {selectedSpotlightOption && (selectedSpotlightOption.recipeCount === 0 || !selectedSpotlightOption.dbId) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-dashed border-border bg-cream px-3 py-2 text-xs text-ink-soft">
            <span>
              {!selectedSpotlightOption.dbId
                ? text(
                    `برچسب «${selectedSpotlightOption.nameFa}» هنوز در جدول تگ‌های دیتابیس ثبت نشده است.`,
                    `Tag "${selectedSpotlightOption.nameEn}" is a preset and not in the database yet.`,
                  )
                : text(
                    `فعلاً دستوری با برچسب «${selectedSpotlightOption.nameFa}» تگ نشده است.`,
                    `No recipes currently carry the "${selectedSpotlightOption.nameEn}" tag yet.`,
                  )}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {!selectedSpotlightOption.dbId && (
                <Button
                  type="button"
                  size="xs"
                  variant="mustard"
                  disabled={addingQuick}
                  onClick={() => void ensureSpotlightTagInDb()}
                >
                  {text("ثبت تگ در دیتابیس", "Register tag")}
                </Button>
              )}
              <Button asChild type="button" size="xs" variant="outline">
                <Link href="/admin/recipes">{text("مدیریت و تگ‌گذاری دستورها", "Tag recipes")}</Link>
              </Button>
            </div>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 font-body text-xs font-bold">
            {text("عنوان نوار فارسی (اختیاری)", "Row Title FA (optional)")}
            <Input
              dir="rtl"
              value={config.occasionSpotlight.titleFa}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: { ...c.occasionSpotlight, titleFa: e.target.value },
                }))
              }
              placeholder={
                selectedSpotlightOption
                  ? `مثلاً: دستورهای ${selectedSpotlightOption.nameFa}`
                  : "مثلاً: دستورهای کریسمسی"
              }
              maxLength={120}
              className="bg-cream text-xs"
            />
          </label>
          <label className="space-y-1 font-body text-xs font-bold">
            {text("عنوان نوار انگلیسی (اختیاری)", "Row Title EN (optional)")}
            <Input
              dir="ltr"
              value={config.occasionSpotlight.titleEn}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: { ...c.occasionSpotlight, titleEn: e.target.value },
                }))
              }
              placeholder={
                selectedSpotlightOption
                  ? `${selectedSpotlightOption.nameEn} Recipes`
                  : "e.g. Christmas Recipes"
              }
              maxLength={120}
              className="bg-cream text-xs"
            />
          </label>
          <label className="space-y-1 font-body text-xs font-bold">
            {text("توضیح زیر عنوان (فارسی)", "Subtitle FA (optional)")}
            <Input
              dir="rtl"
              value={config.occasionSpotlight.subtitleFa}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: { ...c.occasionSpotlight, subtitleFa: e.target.value },
                }))
              }
              placeholder={text("انتخاب ویژه این هفته برای سفره شما", "Curated picks for this occasion")}
              maxLength={240}
              className="bg-cream text-xs"
            />
          </label>
          <label className="space-y-1 font-body text-xs font-bold">
            {text("توضیح زیر عنوان (انگلیسی)", "Subtitle EN (optional)")}
            <Input
              dir="ltr"
              value={config.occasionSpotlight.subtitleEn}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: { ...c.occasionSpotlight, subtitleEn: e.target.value },
                }))
              }
              placeholder="Seasonal recipes curated for the table"
              maxLength={240}
              className="bg-cream text-xs"
            />
          </label>
          <label className="space-y-1 font-body text-xs font-bold">
            {text("نشان بالای نوار فارسی (اختیاری)", "Badge FA (optional)")}
            <Input
              dir="rtl"
              value={config.occasionSpotlight.badgeFa}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: { ...c.occasionSpotlight, badgeFa: e.target.value },
                }))
              }
              placeholder="مناسبت ویژه"
              maxLength={60}
              className="bg-cream text-xs"
            />
          </label>
          <label className="space-y-1 font-body text-xs font-bold">
            {text("نشان بالای نوار انگلیسی (اختیاری)", "Badge EN (optional)")}
            <Input
              dir="ltr"
              value={config.occasionSpotlight.badgeEn}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  occasionSpotlight: { ...c.occasionSpotlight, badgeEn: e.target.value },
                }))
              }
              placeholder="Featured Occasion"
              maxLength={60}
              className="bg-cream text-xs"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-border bg-surface-dim px-3.5 py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <Badge variant={config.occasionSpotlight.enabled ? "solidBrand" : "muted"} size="xs">
              {config.occasionSpotlight.enabled ? text("فعال", "ACTIVE") : text("غیرفعال", "OFF")}
            </Badge>
            <span className="truncate font-display text-sm font-bold text-ink">{previewTitle}</span>
          </div>
          {config.occasionSpotlight.tagSlug && (
            <span dir="ltr" className="font-mono text-[11px] text-ink-soft">
              /recipes?tagGroup=occasion&amp;tag={config.occasionSpotlight.tagSlug}
            </span>
          )}
        </div>
      </Surface>

      {/* Card 2: Full Occasions & World Cuisines Manager */}
      <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
          <div className="flex items-start gap-2.5">
            <CalendarHeart className="mt-0.5 size-4 shrink-0 text-brand-deep" aria-hidden />
            <div>
              <h2 className="font-display text-base font-bold sm:text-lg">
                {text("مدیریت کامل مناسبت‌ها و غذاهای ملل", "Occasions & World Cuisines Manager")}
              </h2>
              <p className="mt-0.5 text-xs text-ink-soft">
                {text(
                  "تگ‌های مناسبت و ملل را همگام‌سازی، اضافه یا ویرایش کنید و با تیک‌زدن مشخص کنید کدام موارد در صفحه اصلی و منوها نمایش داده شوند.",
                  "Sync/edit Occasion and Cuisine tags and check which ones appear on the homepage and navigation menus.",
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="xs"
              variant="mustard"
              disabled={syncing}
              onClick={() => void syncStandardTags()}
              className="gap-1.5 font-body text-xs font-bold"
            >
              {syncing ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="size-3.5" aria-hidden />
              )}
              {text("تکمیل و همگام‌سازی تگ‌ها", "Sync Standard Tags")}
            </Button>
            <Button
              type="button"
              size="xs"
              variant={showAddForm ? "neutral" : "outline"}
              onClick={() => setShowAddForm((open) => !open)}
              className="gap-1.5 font-body text-xs font-bold"
            >
              <Plus className="size-3.5" aria-hidden />
              {text("افزودن مورد جدید", "Quick Add")}
            </Button>
            <Button asChild type="button" size="xs" variant="ghost" className="gap-1 font-body text-xs font-bold">
              <Link href="/admin/tags">
                <Tags className="size-3.5" aria-hidden />
                {text("صفحه برچسب‌ها", "All Tags")}
              </Link>
            </Button>
          </div>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleQuickAddTag}
            className="grid gap-3 rounded-base border border-border bg-cream p-3 sm:grid-cols-4 sm:items-end"
          >
            <label className="space-y-1 font-body text-xs font-bold">
              {text("نام فارسی", "Name (FA)")}
              <Input
                dir="rtl"
                required
                value={newNameFa}
                onChange={(e) => setNewNameFa(e.target.value)}
                placeholder={text("مثلاً: افطاری یا گرجی", "Name FA…")}
                className="bg-surface text-xs"
              />
            </label>
            <label className="space-y-1 font-body text-xs font-bold">
              {text("نام انگلیسی", "Name (EN)")}
              <Input
                dir="ltr"
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                placeholder="e.g. Georgian / Iftar"
                className="bg-surface text-xs"
              />
            </label>
            <label className="space-y-1 font-body text-xs font-bold">
              {text("گروه", "Group")}
              <Select
                dir={isFa ? "rtl" : "ltr"}
                value={newGroup}
                onValueChange={(val) => setNewGroup(val as "occasion" | "heritage")}
              >
                <SelectTrigger className="bg-surface text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="occasion">{text("مناسبت (Occasion)", "Occasion")}</SelectItem>
                  <SelectItem value="heritage">{text("غذاهای ملل (Cuisine)", "World Cuisine")}</SelectItem>
                </SelectContent>
              </Select>
            </label>
            <div className="flex items-center gap-2">
              <Button type="submit" size="sm" variant="success" disabled={addingQuick} className="flex-1 text-xs">
                {addingQuick ? text("ثبت…", "Adding…") : text("ثبت برچسب", "Create")}
              </Button>
              <Button type="button" size="icon-sm" variant="ghost" onClick={() => setShowAddForm(false)}>
                <X className="size-4" aria-hidden />
              </Button>
            </div>
          </form>
        )}

        {editingTag && (
          <div className="grid gap-3 rounded-base border-2 border-brand-deep bg-cream p-3 sm:grid-cols-3 sm:items-end">
            <label className="space-y-1 font-body text-xs font-bold">
              {text("ویرایش نام فارسی", "Edit FA")}
              <Input
                dir="rtl"
                value={editingTag.nameFa}
                onChange={(e) => setEditingTag((prev) => (prev ? { ...prev, nameFa: e.target.value } : null))}
                className="bg-surface text-xs"
              />
            </label>
            <label className="space-y-1 font-body text-xs font-bold">
              {text("ویرایش نام انگلیسی", "Edit EN")}
              <Input
                dir="ltr"
                value={editingTag.nameEn}
                onChange={(e) => setEditingTag((prev) => (prev ? { ...prev, nameEn: e.target.value } : null))}
                className="bg-surface text-xs"
              />
            </label>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="success"
                disabled={savingEdit}
                onClick={() => void saveInlineEdit()}
                className="flex-1 gap-1.5 text-xs"
              >
                <Check className="size-3.5" aria-hidden />
                {savingEdit ? text("ذخیره…", "Saving…") : text("ثبت تغییر", "Update")}
              </Button>
              <Button type="button" size="icon-sm" variant="ghost" onClick={() => setEditingTag(null)}>
                <X className="size-4" aria-hidden />
              </Button>
            </div>
          </div>
        )}

        <Tabs dir={isFa ? "rtl" : "ltr"} defaultValue="home-occasions">
          <TabsList className="h-auto w-full flex-wrap justify-start gap-2 bg-surface-dim p-1.5">
            <TabsTrigger value="home-occasions" className="gap-1.5 font-body text-xs font-bold">
              <CalendarHeart className="size-3.5" aria-hidden />
              <span>{text("کارت‌های صفحه اصلی", "Homepage Cards")}</span>
              <Badge variant="outline" size="xs">
                {formatNum(
                  config.discovery.homeOccasionSlugs.length || DEFAULT_HOME_OCCASION_SLUGS.length,
                  isFa,
                )}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="menu-occasions" className="gap-1.5 font-body text-xs font-bold">
              <Sparkles className="size-3.5" aria-hidden />
              <span>{text("مناسبت‌های منو", "Menu Occasions")}</span>
              <Badge variant="outline" size="xs">
                {formatNum(
                  config.discovery.menuOccasionSlugs.length || DEFAULT_MENU_OCCASION_SLUGS.length,
                  isFa,
                )}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="menu-cuisines" className="gap-1.5 font-body text-xs font-bold">
              <Globe2 className="size-3.5" aria-hidden />
              <span>{text("ملل در منو", "Menu Cuisines")}</span>
              <Badge variant="outline" size="xs">
                {formatNum(
                  config.discovery.menuCuisineSlugs.length || DEFAULT_MENU_CUISINE_SLUGS.length,
                  isFa,
                )}
              </Badge>
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Homepage Occasion Cards */}
          <TabsContent value="home-occasions" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-base border border-border bg-cream px-3 py-2.5">
              <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
                <Switch
                  size="sm"
                  checked={config.discovery.showOccasionsSection}
                  onCheckedChange={(showOccasionsSection) =>
                    setConfig((c) => ({
                      ...c,
                      discovery: { ...c.discovery, showOccasionsSection },
                    }))
                  }
                />
                <span>{text("نمایش گرید کارت‌های مناسبت در صفحه اصلی", "Show Occasions card grid on Homepage")}</span>
              </label>

              <div className="flex items-center gap-2">
                <span className="text-xs text-ink-soft">
                  {config.discovery.homeOccasionSlugs.length === 0
                    ? text("حالت پیش‌فرض (۶ کارت منتخب)", "Default (6 curated cards)")
                    : text(
                        `${formatNum(config.discovery.homeOccasionSlugs.length, true)} مورد تیک خورده (حداکثر ۱۲)`,
                        `${config.discovery.homeOccasionSlugs.length} selected (max 12)`,
                      )}
                </span>
                {config.discovery.homeOccasionSlugs.length > 0 && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      setConfig((c) => ({
                        ...c,
                        discovery: { ...c.discovery, homeOccasionSlugs: [] },
                      }))
                    }
                    className="gap-1 text-xs"
                  >
                    <RotateCcw className="size-3" aria-hidden />
                    {text("پیش‌فرض", "Default")}
                  </Button>
                )}
              </div>
            </div>

            <div className="grid max-h-72 gap-2 overflow-y-auto pe-1 sm:grid-cols-2 lg:grid-cols-3">
              {occasionOptions.map((opt) => {
                const checked = config.discovery.homeOccasionSlugs.includes(opt.slug);
                const id = `home-occ-${opt.slug}`;
                return (
                  <div
                    key={opt.slug}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-base border border-border px-2.5 py-2 text-xs transition-colors",
                      checked ? "bg-mustard/20 font-bold" : "bg-cream",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={checked}
                        onCheckedChange={() => toggleSlugList("homeOccasionSlugs", opt.slug, 12)}
                      />
                      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer truncate font-body">
                        {isFa ? opt.nameFa : opt.nameEn}
                      </label>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span dir="ltr" className="font-mono text-[10px] text-ink-soft">
                        {formatNum(opt.recipeCount, isFa)}
                      </span>
                      {opt.dbId && (
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={text(`ویرایش ${opt.nameFa}`, `Edit ${opt.nameEn}`)}
                          onClick={() =>
                            setEditingTag({
                              id: opt.dbId!,
                              slug: opt.slug,
                              nameFa: opt.nameFa,
                              nameEn: opt.nameEn,
                            })
                          }
                        >
                          <Pencil className="size-3" aria-hidden />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </TabsContent>

          {/* Tab 2: Header/Drawer Occasions */}
          <TabsContent value="menu-occasions" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-border bg-cream px-3 py-2 text-xs">
              <span className="text-ink-soft">
                {config.discovery.menuOccasionSlugs.length === 0
                  ? text(
                      `پیش‌فرض (${formatNum(DEFAULT_MENU_OCCASION_SLUGS.length, true)} مناسبت در منوی بالا و موبایل)`,
                      `Default (${DEFAULT_MENU_OCCASION_SLUGS.length} occasions in navigation)`,
                    )
                  : text(
                      `${formatNum(config.discovery.menuOccasionSlugs.length, true)} مورد انتخاب‌شده برای منو (حداکثر ۲۴)`,
                      `${config.discovery.menuOccasionSlugs.length} selected for menu (max 24)`,
                    )}
              </span>
              {config.discovery.menuOccasionSlugs.length > 0 && (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setConfig((c) => ({
                      ...c,
                      discovery: { ...c.discovery, menuOccasionSlugs: [] },
                    }))
                  }
                  className="gap-1 text-xs"
                >
                  <RotateCcw className="size-3" aria-hidden />
                  {text("پیش‌فرض", "Default")}
                </Button>
              )}
            </div>

            <div className="grid max-h-72 gap-2 overflow-y-auto pe-1 sm:grid-cols-2 lg:grid-cols-3">
              {occasionOptions.map((opt) => {
                const checked = config.discovery.menuOccasionSlugs.includes(opt.slug);
                const id = `menu-occ-${opt.slug}`;
                return (
                  <div
                    key={opt.slug}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-base border border-border px-2.5 py-2 text-xs transition-colors",
                      checked ? "bg-mustard/20 font-bold" : "bg-cream",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={checked}
                        onCheckedChange={() => toggleSlugList("menuOccasionSlugs", opt.slug, 24)}
                      />
                      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer truncate font-body">
                        {isFa ? opt.nameFa : opt.nameEn}
                      </label>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span dir="ltr" className="font-mono text-[10px] text-ink-soft">
                        {formatNum(opt.recipeCount, isFa)}
                      </span>
                      {opt.dbId && (
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={text(`ویرایش ${opt.nameFa}`, `Edit ${opt.nameEn}`)}
                          onClick={() =>
                            setEditingTag({
                              id: opt.dbId!,
                              slug: opt.slug,
                              nameFa: opt.nameFa,
                              nameEn: opt.nameEn,
                            })
                          }
                        >
                          <Pencil className="size-3" aria-hidden />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </TabsContent>

          {/* Tab 3: Header/Drawer Cuisines */}
          <TabsContent value="menu-cuisines" className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-base border border-border bg-cream px-3 py-2 text-xs">
              <span className="text-ink-soft">
                {config.discovery.menuCuisineSlugs.length === 0
                  ? text(
                      `پیش‌فرض (${formatNum(DEFAULT_MENU_CUISINE_SLUGS.length, true)} ملیت در منوی بالا و موبایل)`,
                      `Default (${DEFAULT_MENU_CUISINE_SLUGS.length} cuisines in navigation)`,
                    )
                  : text(
                      `${formatNum(config.discovery.menuCuisineSlugs.length, true)} ملیت انتخاب‌شده برای منو (حداکثر ۲۴)`,
                      `${config.discovery.menuCuisineSlugs.length} selected for menu (max 24)`,
                    )}
              </span>
              {config.discovery.menuCuisineSlugs.length > 0 && (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() =>
                    setConfig((c) => ({
                      ...c,
                      discovery: { ...c.discovery, menuCuisineSlugs: [] },
                    }))
                  }
                  className="gap-1 text-xs"
                >
                  <RotateCcw className="size-3" aria-hidden />
                  {text("پیش‌فرض", "Default")}
                </Button>
              )}
            </div>

            <div className="grid max-h-72 gap-2 overflow-y-auto pe-1 sm:grid-cols-2 lg:grid-cols-3">
              {cuisineOptions.map((opt) => {
                const checked = config.discovery.menuCuisineSlugs.includes(opt.slug);
                const id = `menu-cui-${opt.slug}`;
                return (
                  <div
                    key={opt.slug}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-base border border-border px-2.5 py-2 text-xs transition-colors",
                      checked ? "bg-mustard/20 font-bold" : "bg-cream",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Checkbox
                        id={id}
                        checked={checked}
                        onCheckedChange={() => toggleSlugList("menuCuisineSlugs", opt.slug, 24)}
                      />
                      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer truncate font-body">
                        {isFa ? opt.nameFa : opt.nameEn}
                      </label>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span dir="ltr" className="font-mono text-[10px] text-ink-soft">
                        {formatNum(opt.recipeCount, isFa)}
                      </span>
                      {opt.dbId && (
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={text(`ویرایش ${opt.nameFa}`, `Edit ${opt.nameEn}`)}
                          onClick={() =>
                            setEditingTag({
                              id: opt.dbId!,
                              slug: opt.slug,
                              nameFa: opt.nameFa,
                              nameEn: opt.nameEn,
                            })
                          }
                        >
                          <Pencil className="size-3" aria-hidden />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t-2 border-line pt-3">
          <Button
            type="button"
            variant="success"
            size="sm"
            disabled={saving}
            onClick={() => void onSave()}
            className="gap-2 font-body text-xs font-bold"
          >
            <Save className="size-4" aria-hidden />
            {saving
              ? text("در حال ذخیره…", "Saving…")
              : text("ذخیره تنظیمات مناسبت‌ها و ملل", "Save occasions & cuisines")}
          </Button>
        </div>
      </Surface>
    </div>
  );
}
