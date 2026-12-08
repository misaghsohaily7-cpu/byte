"use client";

import { useEffect, useState } from "react";
import { History, Megaphone, Send, Sparkles, TestTube2, Users } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import {
  SMS_CAMPAIGN_PRESETS,
  estimateSmsSegments,
  smsAudienceSegments,
  type SmsAudienceCounts,
  type SmsAudienceSegment,
  type SmsCampaignHistoryEntry,
} from "@/lib/sms/campaigns";
import type { SmsAuthConfig } from "@/lib/sms/config";

export function SmsCampaignsAdmin({
  smsConfig,
  smsKeyConfigured,
}: {
  smsConfig: SmsAuthConfig;
  smsKeyConfigured: boolean;
}) {
  const { dir, isFa, text, num } = useAdminLang();
  const { toast } = useToast();

  const [title, setTitle] = useState("تخفیف ویژه بایت");
  const [audience, setAudience] = useState<SmsAudienceSegment>("all_sms_users");
  const [message, setMessage] = useState(SMS_CAMPAIGN_PRESETS[0].message);
  const [customPhones, setCustomPhones] = useState("");
  const [testPhone, setTestPhone] = useState("");
  const [audienceCounts, setAudienceCounts] = useState<SmsAudienceCounts>({
    all_sms_users: 0,
    club_members: 0,
    non_members: 0,
    partners: 0,
  });
  const [history, setHistory] = useState<SmsCampaignHistoryEntry[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/admin/sms-campaigns", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.audienceCounts) setAudienceCounts(data.audienceCounts);
        if (Array.isArray(data.history)) setHistory(data.history);
      })
      .catch(() => {});
  }, []);

  const seg = estimateSmsSegments(message);
  const audienceLabels: Record<SmsAudienceSegment, { fa: string; en: string }> = {
    all_sms_users: { fa: `همه کاربران پیامکی (${num(audienceCounts.all_sms_users)})`, en: `All SMS Users (${audienceCounts.all_sms_users})` },
    club_members: { fa: `اعضای فعال بایت کلاب و پرو (${num(audienceCounts.club_members)})`, en: `Active Club/Pro Members (${audienceCounts.club_members})` },
    non_members: { fa: `کاربران غیرعضو کلاب (${num(audienceCounts.non_members)})`, en: `Non-Member Users (${audienceCounts.non_members})` },
    partners: { fa: `همکاران تجاری تاییدشده (${num(audienceCounts.partners)})`, en: `Approved Partners (${audienceCounts.partners})` },
    custom_numbers: { fa: "لیست شماره‌های دلخواه (دستی)", en: "Custom Phone List" },
  };

  async function runAction(opts: { dryRun?: boolean; singleTest?: boolean }) {
    setBusy(true);
    try {
      const payload = {
        title,
        audience,
        message,
        customPhones,
        dryRun: Boolean(opts.dryRun),
        testPhone: opts.singleTest ? testPhone : "",
      };
      const res = await fetch("/api/admin/sms-campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = (data as { error?: string }).error;
        const msg =
          err === "empty_audience"
            ? text("هیچ شماره موبایل فعالی در این گروه پیدا نشد.", "No active phone numbers found in this segment.")
            : err === "sms_provider_not_configured"
              ? text("کلید Kavenegar (SMS_API_KEY) در سرور تنظیم نشده است.", "SMS_API_KEY is missing on server.")
              : text("ارسال ناموفق بود؛ ورودی‌ها را بررسی کنید.", "Failed; please check your inputs.");
        throw new Error(msg);
      }

      if (opts.singleTest) {
        toast({
          title:
            data.mode === "kavenegar"
              ? text("پیامک تست از طریق کاوه‌نگار ارسال شد.", "Test SMS sent via Kavenegar.")
              : text("تست پیامک در حالت توسعه شبیه‌سازی شد.", "Test SMS simulated in local dev mode."),
        });
      } else if (opts.dryRun) {
        toast({
          title: text(
            `پیش‌نمایش: ${num(data.recipientCount)} مخاطب · ${num(data.segments?.segments ?? 1)} صفحه پیامک`,
            `Preview: ${data.recipientCount} recipients · ${data.segments?.segments ?? 1} SMS segment(s)`,
          ),
        });
      } else {
        if (data.entry) setHistory((prev) => [data.entry, ...prev].slice(0, 50));
        toast({
          title:
            data.mode === "kavenegar"
              ? text(`کمپین به ${num(data.sentCount)} مخاطب از طریق کاوه‌نگار ارسال شد.`, `Dispatched to ${data.sentCount} recipients via Kavenegar.`)
              : text(`کمپین برای ${num(data.sentCount)} مخاطب در حالت توسعه شبیه‌سازی و ثبت شد.`, `Simulated dispatch for ${data.sentCount} recipients.`),
        });
      }
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : text("خطا در عملیات پیامکی", "SMS operation error"),
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Surface variant="raised" dir={dir} data-number-locale={isFa ? undefined : "latin"} className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink sm:text-lg">
            <Megaphone className="size-4 text-brand-deep" aria-hidden />
            {text("مرکز ارسال پیامک اطلاع‌رسانی و تخفیف (کاوه‌نگار)", "Promotional & Notification SMS (Kavenegar)")}
          </h2>
          <p className="mt-0.5 text-xs text-ink-soft">
            {text(
              "ارسال پیامک کد تخفیف، معرفی دستور جدید، اطلاع‌رسانی کلاب و پیامک تست قبل از لانچ",
              "Send promo alerts, new recipe drops, membership announcements, and single-number test messages.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={smsKeyConfigured ? "success" : "mustard"} size="xs">
            {smsKeyConfigured ? text("API کاوه‌نگار متصل", "Kavenegar Key Ready") : text("حالت شبیه‌ساز توسعه", "Dev Simulation Mode")}
          </Badge>
          {smsConfig.senderNumber && (
            <Badge variant="outline" size="xs" dir="ltr">
              {smsConfig.senderNumber}
            </Badge>
          )}
        </div>
      </div>

      {/* Presets */}
      <div className="space-y-1.5">
        <p className="flex items-center gap-1.5 font-body text-xs font-bold text-ink-soft">
          <Sparkles className="size-3.5 text-brand-deep" aria-hidden />
          {text("الگوهای آماده (با یک کلیک پر می‌شوند):", "Quick Templates:")}
        </p>
        <div className="flex flex-wrap gap-2">
          {SMS_CAMPAIGN_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                setTitle(preset.title);
                setMessage(preset.message);
              }}
              className="font-body text-xs"
            >
              {isFa ? preset.labelFa : preset.labelEn}
            </Button>
          ))}
        </div>
      </div>

      {/* Campaign composer */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block space-y-1 font-body text-xs font-bold">
            <span>{text("عنوان کمپین (داخلی)", "Campaign Title")}</span>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>

          <label className="block space-y-1 font-body text-xs font-bold">
            <span className="inline-flex items-center gap-1.5">
              <Users className="size-3.5 text-brand-deep" aria-hidden />
              {text("گروه مخاطبان", "Audience Segment")}
            </span>
            <Select value={audience} onValueChange={(v) => setAudience(v as SmsAudienceSegment)}>
              <SelectTrigger className="h-10 font-body text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {smsAudienceSegments.map((segKey) => (
                  <SelectItem key={segKey} value={segKey}>
                    {isFa ? audienceLabels[segKey].fa : audienceLabels[segKey].en}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          {audience === "custom_numbers" && (
            <label className="block space-y-1 font-body text-xs font-bold">
              <span>{text("شماره‌های دلخواه (هر خط یا با ویرگول جدا کنید)", "Custom Iranian Mobile Numbers")}</span>
              <Textarea
                rows={3}
                dir="ltr"
                value={customPhones}
                onChange={(e) => setCustomPhones(e.target.value)}
                placeholder={"09120000001\n09120000002"}
              />
            </label>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 font-body text-xs font-bold">
            <span>{text("متن پیامک", "SMS Message Text")}</span>
            <span className="text-[11px] font-medium text-ink-soft">
              {num(seg.chars)} {text("کاراکتر", "chars")} · {num(seg.segments)} {text("صفحه پیامک", "SMS part(s)")}
            </span>
          </div>
          <Textarea
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={450}
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => runAction({ dryRun: true })} className="font-body text-xs font-bold">
              {text("برآورد و پیش‌نمایش مخاطبان", "Dry-Run Preview")}
            </Button>
            <Button type="button" variant="success" size="sm" disabled={busy} onClick={() => runAction({})} className="gap-1.5 font-body text-xs font-bold">
              <Send className="size-3.5" aria-hidden />
              {busy ? text("در حال ارسال…", "Dispatching…") : text("ارسال پیامک به گروه", "Send Campaign")}
            </Button>
          </div>
        </div>
      </div>

      {/* Single-number test bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-base border border-line bg-cream/70 p-3">
        <TestTube2 className="size-4 shrink-0 text-brand-deep" aria-hidden />
        <span className="font-body text-xs font-bold text-ink">{text("ارسال تکی تست:", "Send Single Test:")}</span>
        <Input
          dir="ltr"
          value={testPhone}
          onChange={(e) => setTestPhone(e.target.value)}
          placeholder="09123456789"
          className="h-9 max-w-[200px] bg-surface text-xs"
        />
        <Button type="button" variant="mustard" size="xs" disabled={busy || !testPhone.trim()} onClick={() => runAction({ singleTest: true })} className="font-body text-xs font-bold">
          {text("ارسال پیامک تست", "Send Test SMS")}
        </Button>
      </div>

      {/* History log */}
      {history.length > 0 && (
        <div className="space-y-2 border-t-2 border-line pt-3">
          <p className="flex items-center gap-1.5 font-body text-xs font-bold text-ink">
            <History className="size-3.5 text-brand-deep" aria-hidden />
            {text("تاریخچه ارسال‌های اخیر", "Recent SMS Dispatch Log")}
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {history.slice(0, 6).map((item) => (
              <div key={item.id} className="rounded-base border border-line bg-surface-dim p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-bold text-ink">{item.title}</span>
                  <Badge variant={item.provider === "kavenegar" ? "success" : "muted"} size="xs">
                    {item.provider === "kavenegar" ? text("کاوه‌نگار", "Live") : text("تست توسعه", "Simulated")}
                  </Badge>
                </div>
                <p className="mt-1 line-clamp-1 text-[11px] text-ink-soft">{item.messagePreview}</p>
                <p className="mt-1 text-[10px] text-ink-soft">
                  {num(item.sentCount)} / {num(item.recipientCount)} {text("ارسال موفق", "sent")} · {new Date(item.createdAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </Surface>
  );
}
