"use client";

import { useMemo, useState } from "react";
import { Award, Eye, ExternalLink, MousePointerClick, Percent, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { AdminEmptyState } from "@/components/admin/admin-ui";
import { PickMediaButton } from "@/components/admin/media-picker";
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
import { useToast } from "@/hooks/use-toast";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import {
  SPONSOR_PLACEMENT_META,
  SPONSOR_TIER_META,
  computeSponsorStats,
  sponsorIsScheduledActive,
  sponsorPlacements,
  sponsorTiers,
  type SponsorPlacement,
  type SponsorRecord,
  type SponsorTier,
} from "@/lib/sponsors";

type SponsorDraft = {
  id?: string;
  nameFa: string;
  nameEn: string;
  taglineFa: string;
  taglineEn: string;
  tier: SponsorTier;
  logoUrl: string;
  targetUrl: string;
  badgeFa: string;
  badgeEn: string;
  placements: SponsorPlacement[];
  active: boolean;
  priority: number;
  startsAt: string;
  endsAt: string;
  contactName: string;
  contactEmail: string;
  notes: string;
};

const dtLocal = (value: string | null | undefined) => {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

const dtIso = (value: string) => (value ? new Date(value).toISOString() : null);

function formatCtr(clicks: number, impressions: number): string {
  if (!Number.isFinite(impressions) || impressions <= 0) return "—";
  return `${((clicks / impressions) * 100).toFixed(1)}%`;
}

const blankSponsor = (): SponsorDraft => ({
  nameFa: "",
  nameEn: "",
  taglineFa: "",
  taglineEn: "",
  tier: "gold",
  logoUrl: "",
  targetUrl: "",
  badgeFa: "",
  badgeEn: "",
  placements: ["home_strip", "footer_bar"],
  active: true,
  priority: 0,
  startsAt: "",
  endsAt: "",
  contactName: "",
  contactEmail: "",
  notes: "",
});

function toDraft(record: SponsorRecord): SponsorDraft {
  return {
    id: record.id,
    nameFa: record.nameFa,
    nameEn: record.nameEn ?? "",
    taglineFa: record.taglineFa ?? "",
    taglineEn: record.taglineEn ?? "",
    tier: record.tier,
    logoUrl: record.logoUrl,
    targetUrl: record.targetUrl,
    badgeFa: record.badgeFa ?? "",
    badgeEn: record.badgeEn ?? "",
    placements: record.placements,
    active: record.active,
    priority: record.priority,
    startsAt: dtLocal(record.startsAt),
    endsAt: dtLocal(record.endsAt),
    contactName: record.contactName ?? "",
    contactEmail: record.contactEmail ?? "",
    notes: record.notes ?? "",
  };
}

const TIER_BADGE_VARIANT: Record<SponsorTier, "solidBrand" | "mustard" | "muted" | "outline"> = {
  platinum: "solidBrand",
  gold: "mustard",
  silver: "muted",
  community: "outline",
};

export function SponsorsAdminPanel({
  initialSponsors,
  onCountChange,
}: {
  initialSponsors: SponsorRecord[];
  onCountChange?: (count: number) => void;
}) {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();

  const [sponsors, setSponsors] = useState<SponsorRecord[]>(initialSponsors);
  const [tierFilter, setTierFilter] = useState<SponsorTier | "all">("all");
  const [draft, setDraft] = useState<SponsorDraft | null>(() =>
    initialSponsors[0] ? toDraft(initialSponsors[0]) : null,
  );
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => computeSponsorStats(sponsors), [sponsors]);
  const filteredSponsors = useMemo(
    () => (tierFilter === "all" ? sponsors : sponsors.filter((s) => s.tier === tierFilter)),
    [sponsors, tierFilter],
  );

  function patchDraft<K extends keyof SponsorDraft>(key: K, value: SponsorDraft[K]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }

  function togglePlacement(placement: SponsorPlacement) {
    setDraft((current) => {
      if (!current) return current;
      const exists = current.placements.includes(placement);
      const next = exists
        ? current.placements.filter((p) => p !== placement)
        : [...current.placements, placement];
      return { ...current, placements: next.length > 0 ? next : [placement] };
    });
  }

  async function refreshSponsors(selectId?: string) {
    const res = await fetch("/api/admin/sponsors", { cache: "no-store" });
    if (!res.ok) throw new Error("refresh_failed");
    const data = (await res.json()) as { sponsors: SponsorRecord[] };
    setSponsors(data.sponsors);
    onCountChange?.(data.sponsors.length);
    if (selectId) {
      const found = data.sponsors.find((s) => s.id === selectId);
      setDraft(found ? toDraft(found) : null);
    }
  }

  async function saveSponsor() {
    if (!draft) return;
    setBusy(true);
    try {
      const payload = {
        ...(draft.id ? { id: draft.id } : {}),
        nameFa: draft.nameFa,
        nameEn: draft.nameEn || null,
        taglineFa: draft.taglineFa || null,
        taglineEn: draft.taglineEn || null,
        tier: draft.tier,
        logoUrl: draft.logoUrl,
        targetUrl: draft.targetUrl,
        badgeFa: draft.badgeFa || null,
        badgeEn: draft.badgeEn || null,
        placements: draft.placements,
        active: draft.active,
        priority: Number.isFinite(draft.priority) ? Math.max(0, Math.floor(draft.priority)) : 0,
        startsAt: dtIso(draft.startsAt),
        endsAt: dtIso(draft.endsAt),
        contactName: draft.contactName || null,
        contactEmail: draft.contactEmail || null,
        notes: draft.notes || null,
      };
      const res = await fetch("/api/admin/sponsors", {
        method: draft.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? "save_failed");
      }
      const data = (await res.json()) as { sponsor: SponsorRecord };
      await refreshSponsors(data.sponsor.id);
      toast({
        title: draft.id
          ? text("اسپانسر به‌روزرسانی شد", "Sponsor updated")
          : text("اسپانسر جدید ثبت شد", "Sponsor created"),
      });
    } catch (error) {
      toast({
        title:
          error instanceof Error
            ? text(`خطا در ذخیره: ${error.message}`, `Save failed: ${error.message}`)
            : text("خطا در ذخیره اسپانسر", "Could not save sponsor"),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  async function removeSponsor() {
    if (!draft?.id) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/sponsors?id=${encodeURIComponent(draft.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("delete_failed");
      await refreshSponsors();
      setDraft(null);
      toast({ title: text("اسپانسر حذف شد", "Sponsor removed") });
    } catch {
      toast({ title: text("حذف اسپانسر ناموفق بود", "Could not delete sponsor"), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div dir={dir} data-number-locale={isFa ? undefined : "latin"} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink">
            <Award className="size-5 text-brand-deep" aria-hidden />
            {text("پنل مدیریت اسپانسرها و حامیان برند", "Brand Sponsors & Partners Hub")}
          </h2>
          <p className="mt-0.5 text-xs text-ink-soft">
            {text(
              "ثبت حامیان مالی در سطوح پلاتینیوم، طلایی، نقره‌ای و همراه با شمارندهٔ اختصاصی کلیک و زمان‌بندی نمایش",
              "Manage tiered brand sponsorships with dedicated click tracking, placements, and schedule windows.",
            )}
          </p>
        </div>
        <Button type="button" variant="mustard" onClick={() => setDraft(blankSponsor())} className="gap-1.5 font-body text-xs font-bold">
          <Plus className="size-4" aria-hidden />
          {text("افزودن اسپانسر جدید", "New Sponsor")}
        </Button>
      </div>

      {/* KPI summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Surface variant="raised" className="p-3.5">
          <p className="font-body text-xs text-ink-soft">{text("کل اسپانسرها", "Total Sponsors")}</p>
          <p className="mt-1 font-display text-2xl font-black text-ink">{num(stats.total)}</p>
        </Surface>
        <Surface variant="raised" className="p-3.5">
          <p className="font-body text-xs text-ink-soft">{text("در حال نمایش زنده", "Live Now")}</p>
          <p className="mt-1 font-display text-2xl font-black text-leaf-deep">{num(stats.active)}</p>
        </Surface>
        <Surface variant="raised" className="p-3.5">
          <p className="font-body text-xs text-ink-soft">{text("مجموع نمایش", "Total Impressions")}</p>
          <p className="mt-1 font-display text-2xl font-black text-ink">{num(stats.totalImpressions)}</p>
        </Surface>
        <Surface variant="raised" className="p-3.5">
          <p className="font-body text-xs text-ink-soft">{text("مجموع کلیک حامیان", "Total Sponsor Clicks")}</p>
          <p className="mt-1 font-display text-2xl font-black text-brand-deep">{num(stats.totalClicks)}</p>
        </Surface>
        <Surface variant="raised" className="p-3.5">
          <p className="font-body text-xs text-ink-soft">{text("نرخ کلیک کل (CTR)", "Overall CTR")}</p>
          <p dir="ltr" className="mt-1 font-mono text-2xl font-black text-leaf-deep">
            {formatCtr(stats.totalClicks, stats.totalImpressions)}
          </p>
        </Surface>
      </div>

      {/* Tier filters */}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="xs"
          variant={tierFilter === "all" ? "mustard" : "outline"}
          onClick={() => setTierFilter("all")}
          className="font-body text-xs"
        >
          {text("همه سطوح", "All tiers")} ({num(sponsors.length)})
        </Button>
        {sponsorTiers.map((tier) => (
          <Button
            key={tier}
            type="button"
            size="xs"
            variant={tierFilter === tier ? "mustard" : "outline"}
            onClick={() => setTierFilter(tier)}
            className="font-body text-xs"
          >
            {isFa ? SPONSOR_TIER_META[tier].labelFa : SPONSOR_TIER_META[tier].labelEn} ({num(stats.byTier[tier])})
          </Button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] lg:items-start">
        {/* Sponsors list */}
        <div className="space-y-2.5">
          {filteredSponsors.length === 0 ? (
            <AdminEmptyState
              icon={<Award className="mx-auto size-8 text-ink-soft" aria-hidden />}
              message={text(
                "هنوز اسپانسری ثبت نشده است. اولین حامی رسمی بایت را اضافه کنید.",
                "No sponsors registered yet. Click New Sponsor to add one.",
              )}
              className="flex min-h-48 flex-col items-center justify-center"
            />
          ) : (
            filteredSponsors.map((s) => {
              const live = sponsorIsScheduledActive(s);
              const selected = draft?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setDraft(toDraft(s))}
                  className={`flex w-full items-center gap-3 rounded-base border-2 p-3 text-start transition-colors ${
                    selected
                      ? "border-border bg-mustard/20 shadow-hard-sm"
                      : "border-line bg-surface hover:border-border"
                  }`}
                >
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-base border border-line bg-cream p-1">
                    <img src={s.logoUrl} alt={s.nameFa} className="max-h-full max-w-full object-contain" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant={TIER_BADGE_VARIANT[s.tier]} size="xs">
                        {isFa ? SPONSOR_TIER_META[s.tier].labelFa : SPONSOR_TIER_META[s.tier].labelEn}
                      </Badge>
                      <Badge variant={live ? "success" : "muted"} size="xs">
                        {live ? text("زنده", "Live") : text("غیرفعال / زمان‌بندی", "Paused / Scheduled")}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate font-display text-sm font-bold text-ink">
                      {isFa ? s.nameFa : s.nameEn || s.nameFa}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-soft">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3" aria-hidden />
                        {num(s.impressions ?? 0)} {text("نمایش", "views")}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <MousePointerClick className="size-3" aria-hidden />
                        {num(s.clicks)} {text("کلیک", "clicks")}
                      </span>
                      <span>·</span>
                      <span dir="ltr" className="inline-flex items-center gap-0.5 font-mono font-bold text-ink">
                        <Percent className="size-2.5" aria-hidden />
                        {formatCtr(s.clicks, s.impressions ?? 0)}
                      </span>
                      <span>·</span>
                      <span>
                        {s.placements
                          .map((p) => (isFa ? SPONSOR_PLACEMENT_META[p].labelFa : SPONSOR_PLACEMENT_META[p].labelEn))
                          .join("، ")}
                      </span>
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Sponsor editor */}
        <Surface variant="raised" className="space-y-4 p-4 sm:p-5">
          {!draft ? (
            <div className="py-10 text-center text-sm text-ink-soft">
              {text("یک اسپانسر را از لیست انتخاب کنید یا روی «افزودن اسپانسر جدید» بزنید.", "Select a sponsor from the list or create a new one.")}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 border-b-2 border-line pb-3">
                <h3 className="font-display text-base font-bold text-ink">
                  {draft.id ? text("ویرایش اسپانسر", "Edit Sponsor") : text("اسپانسر جدید", "New Sponsor")}
                </h3>
                <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
                  <Switch checked={draft.active} onCheckedChange={(active) => patchDraft("active", active)} />
                  <span>{text("فعال", "Active")}</span>
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("نام برند (فارسی)*", "Brand Name (FA)*")}</span>
                  <Input value={draft.nameFa} onChange={(e) => patchDraft("nameFa", e.target.value)} placeholder="آرد ستاره، قهوه‌خانه…" />
                </label>
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("نام برند (انگلیسی)", "Brand Name (EN)")}</span>
                  <Input dir="ltr" value={draft.nameEn} onChange={(e) => patchDraft("nameEn", e.target.value)} placeholder="Setareh Flour Co." />
                </label>
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("شعار کوتاه (فارسی)", "Tagline (FA)")}</span>
                  <Input value={draft.taglineFa} onChange={(e) => patchDraft("taglineFa", e.target.value)} placeholder="تامین‌کننده رسمی آرد نانوایی بایت" />
                </label>
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("شعار کوتاه (انگلیسی)", "Tagline (EN)")}</span>
                  <Input dir="ltr" value={draft.taglineEn} onChange={(e) => patchDraft("taglineEn", e.target.value)} placeholder="Official Artisan Flour Partner" />
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("سطح اسپانسری*", "Sponsorship Tier*")}</span>
                  <Select value={draft.tier} onValueChange={(v) => patchDraft("tier", v as SponsorTier)}>
                    <SelectTrigger className="h-10 font-body text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {sponsorTiers.map((t) => (
                        <SelectItem key={t} value={t}>
                          {isFa ? SPONSOR_TIER_META[t].labelFa : SPONSOR_TIER_META[t].labelEn}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </label>

                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("اولویت نمایش (عدد کوچک‌تر = بالاتر)", "Priority (smaller = higher)")}</span>
                  <Input
                    dir="ltr"
                    type="number"
                    min={0}
                    max={10000}
                    value={draft.priority}
                    onChange={(e) => patchDraft("priority", Number(e.target.value) || 0)}
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-body text-xs font-bold">{text("آدرس لوگوی اسپانسر*", "Sponsor Logo URL*")}</span>
                  <PickMediaButton
                    onPick={(url) => patchDraft("logoUrl", url)}
                    label={text("انتخاب لوگو از رسانه", "Pick logo from media")}
                  />
                </div>
                <Input
                  dir="ltr"
                  value={draft.logoUrl}
                  onChange={(e) => patchDraft("logoUrl", e.target.value)}
                  placeholder="/uploads/... یا https://..."
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 font-body text-xs font-bold sm:col-span-2">
                  <span>{text("لینک مقصد کلیک*", "Target Click URL*")}</span>
                  <Input dir="ltr" value={draft.targetUrl} onChange={(e) => patchDraft("targetUrl", e.target.value)} placeholder="https://brand.example.com یا /shop" />
                </label>
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("برچسب سفارشی (فارسی، اختیاری)", "Custom Badge (FA)")}</span>
                  <Input value={draft.badgeFa} onChange={(e) => patchDraft("badgeFa", e.target.value)} placeholder="حامی ویژه این ماه" />
                </label>
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("برچسب سفارشی (انگلیسی)", "Custom Badge (EN)")}</span>
                  <Input dir="ltr" value={draft.badgeEn} onChange={(e) => patchDraft("badgeEn", e.target.value)} placeholder="Featured Sponsor" />
                </label>
              </div>

              {/* Placements */}
              <div className="space-y-2 rounded-base border border-line bg-cream/60 p-3">
                <p className="font-body text-xs font-bold text-ink">{text("محل‌های نمایش اسپانسر", "Display Placements")}</p>
                <div className="flex flex-wrap gap-2">
                  {sponsorPlacements.map((p) => {
                    const checked = draft.placements.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => togglePlacement(p)}
                        className={`rounded-base border-2 px-3 py-1.5 text-xs font-bold transition-colors ${
                          checked
                            ? "border-border bg-mustard text-ink-on-accent shadow-hard-sm"
                            : "border-line bg-surface text-ink-soft hover:border-border"
                        }`}
                      >
                        {isFa ? SPONSOR_PLACEMENT_META[p].labelFa : SPONSOR_PLACEMENT_META[p].labelEn}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Schedule */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("شروع قرارداد (اختیاری)", "Starts At (optional)")}</span>
                  <Input dir="ltr" type="datetime-local" value={draft.startsAt} onChange={(e) => patchDraft("startsAt", e.target.value)} />
                </label>
                <label className="space-y-1 font-body text-xs font-bold">
                  <span>{text("پایان قرارداد (اختیاری)", "Ends At (optional)")}</span>
                  <Input dir="ltr" type="datetime-local" value={draft.endsAt} onChange={(e) => patchDraft("endsAt", e.target.value)} />
                </label>
              </div>

              {/* Private CRM contact notes */}
              <div className="space-y-3 rounded-base border border-line bg-surface-dim p-3">
                <p className="font-body text-xs font-bold text-ink-soft">
                  {text("اطلاعات داخلی قرارداد اسپانسر (در سایت عمومی نمایش داده نمی‌شود)", "Internal CRM Notes (never exposed publicly)")}
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 font-body text-xs">
                    <span>{text("نام رابط", "Contact Name")}</span>
                    <Input value={draft.contactName} onChange={(e) => patchDraft("contactName", e.target.value)} />
                  </label>
                  <label className="space-y-1 font-body text-xs">
                    <span>{text("ایمیل رابط", "Contact Email")}</span>
                    <Input dir="ltr" type="email" value={draft.contactEmail} onChange={(e) => patchDraft("contactEmail", e.target.value)} />
                  </label>
                </div>
                <label className="block space-y-1 font-body text-xs">
                  <span>{text("یادداشت قرارداد / تعرفه", "Deal / Contract Notes")}</span>
                  <Textarea rows={2} value={draft.notes} onChange={(e) => patchDraft("notes", e.target.value)} />
                </label>
              </div>

              {/* Live card preview */}
              {draft.logoUrl && draft.nameFa && (
                <div className="rounded-base border-2 border-dashed border-border bg-cream p-3">
                  <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-ink-soft">
                    <Sparkles className="size-3.5 text-brand-deep" aria-hidden />
                    {text("پیش‌نمایش کارت عمومی اسپانسر", "Live Public Preview")}
                  </p>
                  <div className="flex items-center justify-between gap-3 rounded-base border-2 border-border bg-surface p-3 shadow-hard-sm">
                    <div className="flex min-w-0 items-center gap-3">
                      <img src={draft.logoUrl} alt={draft.nameFa} className="size-10 rounded-sm border border-line bg-cream object-contain p-1" />
                      <div className="min-w-0">
                        <Badge variant={TIER_BADGE_VARIANT[draft.tier]} size="xs">
                          {(isFa ? draft.badgeFa : draft.badgeEn) || (isFa ? SPONSOR_TIER_META[draft.tier].labelFa : SPONSOR_TIER_META[draft.tier].labelEn)}
                        </Badge>
                        <p className="mt-1 truncate font-display text-sm font-bold text-ink">
                          {isFa ? draft.nameFa : draft.nameEn || draft.nameFa}
                        </p>
                        {(isFa ? draft.taglineFa : draft.taglineEn) && (
                          <p className="truncate text-xs text-ink-soft">{isFa ? draft.taglineFa : draft.taglineEn}</p>
                        )}
                      </div>
                    </div>
                    <ExternalLink className="size-4 shrink-0 text-ink-soft" aria-hidden />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-line pt-3">
                {draft.id ? (
                  <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={removeSponsor} className="gap-1.5 font-body text-xs font-bold">
                    <Trash2 className="size-3.5" aria-hidden />
                    {text("حذف اسپانسر", "Delete")}
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="button" variant="success" size="sm" disabled={busy} onClick={saveSponsor} className="gap-1.5 font-body text-xs font-bold">
                  <Save className="size-4" aria-hidden />
                  {busy ? text("در حال ذخیره…", "Saving…") : text("ذخیره اسپانسر", "Save Sponsor")}
                </Button>
              </div>
            </>
          )}
        </Surface>
      </div>
    </div>
  );
}
