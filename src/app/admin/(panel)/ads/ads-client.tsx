"use client";

import { useMemo, useState } from "react";
import { Award, Eye, ExternalLink, Megaphone, MousePointerClick, Percent, Plus, Save, Trash2 } from "lucide-react";
import { AdminEmptyState, AdminPageHeader } from "@/components/admin/admin-ui";
import { PickMediaButton } from "@/components/admin/media-picker";
import { SponsorsAdminPanel } from "@/components/admin/sponsors-admin-panel";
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
import { useLanguage } from "@/context/language-context";
import { useToast } from "@/hooks/use-toast";
import {
  AD_SLOT_META,
  adCampaignIsScheduledActive,
  adSlots,
  type AdSlot,
} from "@/lib/ads";
import type { AdminAdCampaign } from "@/lib/repositories/ads";
import type { SponsorRecord } from "@/lib/sponsors";

type CampaignDraft = {
  id?: string;
  title: string;
  slot: AdSlot;
  imageUrl: string;
  mobileImageUrl: string;
  altFa: string;
  altEn: string;
  targetUrl: string;
  sponsorName: string;
  badgeLabelFa: string;
  badgeLabelEn: string;
  active: boolean;
  priority: number;
  startsAt: string;
  endsAt: string;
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

const blankDraft = (): CampaignDraft => ({
  title: "",
  slot: "top_leaderboard",
  imageUrl: "",
  mobileImageUrl: "",
  altFa: "",
  altEn: "",
  targetUrl: "",
  sponsorName: "",
  badgeLabelFa: "",
  badgeLabelEn: "",
  active: true,
  priority: 0,
  startsAt: "",
  endsAt: "",
});

function toDraft(campaign: AdminAdCampaign): CampaignDraft {
  return {
    id: campaign.id,
    title: campaign.title,
    slot: campaign.slot,
    imageUrl: campaign.imageUrl,
    mobileImageUrl: campaign.mobileImageUrl ?? "",
    altFa: campaign.altFa,
    altEn: campaign.altEn ?? "",
    targetUrl: campaign.targetUrl,
    sponsorName: campaign.sponsorName ?? "",
    badgeLabelFa: campaign.badgeLabelFa ?? "",
    badgeLabelEn: campaign.badgeLabelEn ?? "",
    active: campaign.active,
    priority: campaign.priority,
    startsAt: dtLocal(campaign.startsAt),
    endsAt: dtLocal(campaign.endsAt),
  };
}

export function AdsClient({
  initialCampaigns,
  initialSponsors = [],
}: {
  initialCampaigns: AdminAdCampaign[];
  initialSponsors?: SponsorRecord[];
}) {
  const { toast } = useToast();
  const { isFa } = useLanguage();
  const text = (fa: string, en: string) => (isFa ? fa : en);

  const [activeTab, setActiveTab] = useState<"banners" | "sponsors">("banners");
  const [sponsorsCount, setSponsorsCount] = useState(initialSponsors.length);
  const [campaigns, setCampaigns] = useState<AdminAdCampaign[]>(initialCampaigns);
  const [slotFilter, setSlotFilter] = useState<AdSlot | "all">("all");
  const [draft, setDraft] = useState<CampaignDraft | null>(() =>
    initialCampaigns[0] ? toDraft(initialCampaigns[0]) : null,
  );
  const [busy, setBusy] = useState(false);

  const filteredCampaigns = useMemo(
    () => (slotFilter === "all" ? campaigns : campaigns.filter((c) => c.slot === slotFilter)),
    [campaigns, slotFilter],
  );

  function patchDraft<K extends keyof CampaignDraft>(key: K, value: CampaignDraft[K]) {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
  }

  async function refreshCampaigns(selectedId?: string) {
    const response = await fetch("/api/admin/ads", { cache: "no-store" });
    if (!response.ok) throw new Error("refresh_failed");
    const data = (await response.json()) as { campaigns: AdminAdCampaign[] };
    setCampaigns(data.campaigns);
    if (selectedId) {
      const found = data.campaigns.find((c) => c.id === selectedId);
      setDraft(found ? toDraft(found) : null);
    }
  }

  async function saveCampaign() {
    if (!draft) return;
    setBusy(true);
    try {
      const payload = {
        title: draft.title,
        slot: draft.slot,
        imageUrl: draft.imageUrl,
        mobileImageUrl: draft.mobileImageUrl || null,
        altFa: draft.altFa,
        altEn: draft.altEn || null,
        targetUrl: draft.targetUrl,
        sponsorName: draft.sponsorName || null,
        badgeLabelFa: draft.badgeLabelFa || null,
        badgeLabelEn: draft.badgeLabelEn || null,
        active: draft.active,
        priority: Number.isFinite(draft.priority) ? Math.max(0, Math.floor(draft.priority)) : 0,
        startsAt: dtIso(draft.startsAt),
        endsAt: dtIso(draft.endsAt),
      };
      const response = await fetch(
        draft.id ? `/api/admin/ads/${draft.id}` : "/api/admin/ads",
        {
          method: draft.id ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!response.ok) {
        throw new Error(
          text(
            "مقادیر فرم را بررسی کن (آدرس تصویر و لینک مقصد باید مسیر سایت یا https باشد).",
            "Check form inputs (image URL and target URL must be site path or https).",
          ),
        );
      }
      const data = (await response.json()) as { campaign: AdminAdCampaign };
      await refreshCampaigns(data.campaign.id);
      toast({ title: text("کمپین تبلیغاتی ذخیره شد.", "Ad campaign saved.") });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : text("ذخیره ناموفق بود.", "Save failed."),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  async function removeCampaign() {
    if (!draft?.id) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/ads/${draft.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error(text("حذف ناموفق بود.", "Delete failed."));
      await refreshCampaigns();
      setDraft(null);
      toast({ title: text("کمپین حذف شد.", "Ad campaign deleted.") });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : text("حذف ناموفق بود.", "Delete failed."),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  const slotMeta = draft ? AD_SLOT_META[draft.slot] : null;
  const selectedCampaign = draft?.id
    ? (campaigns.find((c) => c.id === draft.id) ?? null)
    : null;

  return (
    <div dir={isFa ? "rtl" : "ltr"} className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <AdminPageHeader
        kicker="MONETIZATION · AD ENGINE & SPONSORS"
        title={text("تبلیغات و اسپانسرها", "Ads & Sponsors")}
        subtitle={text(
          "مدیریت بنرهای تبلیغاتی، پنل اختصاصی حامیان (اسپانسرها) و آمار کلیک",
          "Manage banner slots, brand sponsorship tiers, placements, and click analytics",
        )}
        actions={
          activeTab === "banners" ? (
            <Button
              type="button"
              variant="mustard"
              size="sm"
              onClick={() => setDraft(blankDraft())}
              className="gap-2 font-mono text-xs uppercase"
            >
              <Plus className="size-4" aria-hidden />
              {text("کمپین جدید", "New campaign")}
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center gap-2 border-b-2 border-line pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("banners")}
          className={`inline-flex items-center gap-2 rounded-base border-2 px-4 py-2 text-xs font-bold transition-colors ${
            activeTab === "banners"
              ? "border-border bg-mustard text-ink-on-accent shadow-hard-sm"
              : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink"
          }`}
        >
          <Megaphone className="size-4" aria-hidden />
          <span>{text("بنرهای تبلیغاتی", "Banner Ads")}</span>
          <Badge variant="muted" size="xs">{campaigns.length}</Badge>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("sponsors")}
          className={`inline-flex items-center gap-2 rounded-base border-2 px-4 py-2 text-xs font-bold transition-colors ${
            activeTab === "sponsors"
              ? "border-border bg-mustard text-ink-on-accent shadow-hard-sm"
              : "border-line bg-surface text-ink-soft hover:border-border hover:text-ink"
          }`}
        >
          <Award className="size-4" aria-hidden />
          <span>{text("پنل اسپانسرها", "Sponsors Panel")}</span>
          <Badge variant="muted" size="xs">{sponsorsCount}</Badge>
        </button>
      </div>

      {activeTab === "sponsors" ? (
        <SponsorsAdminPanel initialSponsors={initialSponsors} onCountChange={setSponsorsCount} />
      ) : (
      <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <Surface variant="raised" className="h-fit space-y-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              {text("کمپین‌ها", "Campaigns")} ({filteredCampaigns.length})
            </h2>
            <Select value={slotFilter} onValueChange={(v) => setSlotFilter(v as AdSlot | "all")}>
              <SelectTrigger className="h-8 w-36 bg-cream text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{text("همه جایگاه‌ها", "All slots")}</SelectItem>
                {adSlots.map((slot) => (
                  <SelectItem key={slot} value={slot}>
                    {isFa ? AD_SLOT_META[slot].labelFa : AD_SLOT_META[slot].labelEn}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {filteredCampaigns.length === 0 ? (
            <AdminEmptyState
              icon={<Megaphone className="mx-auto size-7 text-ink-soft" aria-hidden />}
              message={text("هنوز بنری ثبت نشده است.", "No ad campaigns yet.")}
              className="p-4"
            />
          ) : (
            <ul className="space-y-2">
              {filteredCampaigns.map((campaign) => {
                const selected = draft?.id === campaign.id;
                const liveNow = adCampaignIsScheduledActive(campaign);
                return (
                  <li key={campaign.id}>
                    <button
                      type="button"
                      onClick={() => setDraft(toDraft(campaign))}
                      className={`w-full rounded-base border-2 border-border p-3 text-start transition-colors ${
                        selected ? "bg-mustard/20 shadow-hard-xs" : "bg-cream hover:bg-surface-dim"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-sm">{campaign.title}</span>
                        <Badge variant={liveNow ? "success" : "muted"} size="xs">
                          {liveNow ? text("فعال", "Live") : campaign.active ? text("زمان‌بندی", "Scheduled") : text("خاموش", "Paused")}
                        </Badge>
                      </div>
                      <p className="mt-1 truncate font-mono text-[10px] text-ink-soft">
                        {isFa ? AD_SLOT_META[campaign.slot].labelFa : AD_SLOT_META[campaign.slot].labelEn}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-ink-soft">
                        <span>{text("اولویت", "Priority")}: {campaign.priority}</span>
                        <div className="flex items-center gap-2.5" dir="ltr">
                          <span className="inline-flex items-center gap-1" title={text("نمایش", "Impressions")}>
                            <Eye className="size-3" aria-hidden />
                            {campaign.impressionCount}
                          </span>
                          <span className="inline-flex items-center gap-1" title={text("کلیک", "Clicks")}>
                            <MousePointerClick className="size-3" aria-hidden />
                            {campaign.clickCount}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-bold text-ink" title="CTR">
                            <Percent className="size-2.5" aria-hidden />
                            {formatCtr(campaign.clickCount, campaign.impressionCount)}
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Surface>

        {draft ? (
          <Surface variant="raised" className="space-y-5 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-4">
              <div>
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-brand-deep">
                  {draft.id ? text("ویرایش کمپین", "Edit campaign") : text("کمپین تازه", "New campaign")}
                </p>
                <h2 className="mt-1 font-display text-xl font-bold">
                  {draft.title || text("بنر بدون عنوان", "Untitled banner")}
                </h2>
              </div>
              {draft.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void removeCampaign()}
                  className="gap-1.5 border-brand-deep font-mono text-xs text-brand-deep hover:bg-brand-deep hover:text-surface"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                  {text("حذف", "Delete")}
                </Button>
              )}
            </div>

            {selectedCampaign && (
              <div className="grid grid-cols-3 gap-2.5 rounded-base border-2 border-line bg-cream p-3">
                <div>
                  <p className="font-mono text-[10px] uppercase text-ink-soft">
                    {text("تعداد نمایش", "Impressions")}
                  </p>
                  <p dir="ltr" className="mt-0.5 font-mono text-base font-bold text-ink">
                    {selectedCampaign.impressionCount.toLocaleString("en-US")}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-ink-soft">
                    {text("تعداد کلیک", "Clicks")}
                  </p>
                  <p dir="ltr" className="mt-0.5 font-mono text-base font-bold text-brand-deep">
                    {selectedCampaign.clickCount.toLocaleString("en-US")}
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-ink-soft">
                    {text("نرخ کلیک (CTR)", "CTR")}
                  </p>
                  <p dir="ltr" className="mt-0.5 font-mono text-base font-bold text-leaf-deep">
                    {formatCtr(selectedCampaign.clickCount, selectedCampaign.impressionCount)}
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("عنوان داخلی کمپین", "Campaign title")}
                <Input
                  value={draft.title}
                  onChange={(e) => patchDraft("title", e.target.value)}
                  placeholder={text("مثلاً: اسپانسر آرد نول پاییز", "e.g. Autumn Flour Sponsor")}
                  maxLength={120}
                />
              </label>

              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("جایگاه نمایش", "Placement slot")}
                <Select value={draft.slot} onValueChange={(v) => patchDraft("slot", v as AdSlot)}>
                  <SelectTrigger className="bg-cream text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {adSlots.map((slot) => (
                      <SelectItem key={slot} value={slot}>
                        {isFa ? AD_SLOT_META[slot].labelFa : AD_SLOT_META[slot].labelEn} ({AD_SLOT_META[slot].sizeHint})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
            </div>

            {slotMeta && (
              <p className="rounded-base border-2 border-line bg-cream px-3 py-2 text-xs text-ink-soft">
                <span className="font-mono font-bold text-ink" dir="ltr">{slotMeta.sizeHint}</span>
                {" — "}
                {isFa ? slotMeta.descriptionFa : slotMeta.descriptionEn}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("تصویر دسکتاپ", "Desktop image URL")}
                <Input
                  dir="ltr"
                  value={draft.imageUrl}
                  onChange={(e) => patchDraft("imageUrl", e.target.value)}
                  placeholder="/uploads/banner.webp or https://…"
                />
              </label>
              <PickMediaButton
                label={text("انتخاب از رسانه‌ها", "Choose media")}
                onPick={(url, altFa, altEn) =>
                  setDraft((c) =>
                    c
                      ? {
                          ...c,
                          imageUrl: url,
                          altFa: c.altFa || altFa || c.title,
                          altEn: c.altEn || altEn || "",
                        }
                      : c,
                  )
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("تصویر موبایل (اختیاری)", "Mobile image URL (optional)")}
                <Input
                  dir="ltr"
                  value={draft.mobileImageUrl}
                  onChange={(e) => patchDraft("mobileImageUrl", e.target.value)}
                  placeholder="/uploads/banner-mobile.webp"
                />
              </label>
              <PickMediaButton
                label={text("انتخاب تصویر موبایل", "Choose mobile")}
                onPick={(url) => patchDraft("mobileImageUrl", url)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("متن جایگزین فارسی (Alt)", "Persian Alt text")}
                <Input
                  dir="rtl"
                  value={draft.altFa}
                  onChange={(e) => patchDraft("altFa", e.target.value)}
                  maxLength={200}
                />
              </label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("متن جایگزین انگلیسی (اختیاری)", "English Alt text (optional)")}
                <Input
                  dir="ltr"
                  value={draft.altEn}
                  onChange={(e) => patchDraft("altEn", e.target.value)}
                  maxLength={200}
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("لینک مقصد", "Target URL")}
                <Input
                  dir="ltr"
                  value={draft.targetUrl}
                  onChange={(e) => patchDraft("targetUrl", e.target.value)}
                  placeholder="/club or https://sponsor.example"
                />
              </label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("نام اسپانسر (اختیاری)", "Sponsor name (optional)")}
                <Input
                  value={draft.sponsorName}
                  onChange={(e) => patchDraft("sponsorName", e.target.value)}
                  maxLength={80}
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("برچسب فارسی (پیش‌فرض: تبلیغ)", "Badge label FA (default: تبلیغ)")}
                <Input
                  dir="rtl"
                  value={draft.badgeLabelFa}
                  onChange={(e) => patchDraft("badgeLabelFa", e.target.value)}
                  maxLength={40}
                />
              </label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("برچسب انگلیسی (پیش‌فرض: Sponsored)", "Badge label EN (default: Sponsored)")}
                <Input
                  dir="ltr"
                  value={draft.badgeLabelEn}
                  onChange={(e) => patchDraft("badgeLabelEn", e.target.value)}
                  maxLength={40}
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("اولویت (عدد کمتر = بالاتر)", "Priority")}
                <Input
                  type="number"
                  min={0}
                  max={10000}
                  value={draft.priority}
                  onChange={(e) => patchDraft("priority", Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("شروع نمایش", "Starts at")}
                <Input
                  type="datetime-local"
                  value={draft.startsAt}
                  onChange={(e) => patchDraft("startsAt", e.target.value)}
                />
              </label>
              <label className="space-y-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                {text("پایان نمایش", "Ends at")}
                <Input
                  type="datetime-local"
                  value={draft.endsAt}
                  onChange={(e) => patchDraft("endsAt", e.target.value)}
                />
              </label>
            </div>

            {draft.imageUrl && (
              <div className="space-y-2 border-t-2 border-line pt-4">
                <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  {text("پیش‌نمایش بنر", "Banner preview")}
                </p>
                <div className="overflow-hidden rounded-base border-2 border-border bg-cream p-2">
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-mono text-ink-soft">
                    <span>
                      {(isFa ? draft.badgeLabelFa : draft.badgeLabelEn) || text("تبلیغ", "Sponsored")}
                      {draft.sponsorName ? ` · ${draft.sponsorName}` : ""}
                    </span>
                    <span className="inline-flex items-center gap-1" dir="ltr">
                      <ExternalLink className="size-3" aria-hidden />
                      {draft.targetUrl || "/"}
                    </span>
                  </div>
                  <img
                    src={draft.imageUrl}
                    alt={draft.altFa || draft.title || "Banner preview"}
                    className="max-h-36 w-full rounded-base border border-border object-cover"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 border-t-2 border-line pt-4">
              <label className="flex cursor-pointer items-center gap-2.5 font-mono text-xs font-bold">
                <Switch
                  checked={draft.active}
                  onCheckedChange={(checked) => patchDraft("active", checked)}
                />
                <span>{text("کمپین فعال باشد", "Campaign active")}</span>
              </label>

              <Button
                type="button"
                variant="success"
                size="sm"
                disabled={busy}
                onClick={() => void saveCampaign()}
                className="gap-2 font-mono text-xs uppercase"
              >
                <Save className="size-4" aria-hidden />
                {busy ? text("در حال ذخیره…", "Saving…") : text("ذخیره کمپین", "Save campaign")}
              </Button>
            </div>
          </Surface>
        ) : (
          <AdminEmptyState
            icon={<Megaphone className="mx-auto size-8 text-ink-soft" aria-hidden />}
            message={text(
              "یک کمپین را انتخاب کن یا کمپین جدید بساز.",
              "Select an existing campaign or create a new banner.",
            )}
            className="flex min-h-64 flex-col items-center justify-center"
          />
        )}
      </div>
      )}
    </div>
  );
}
