"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, MessageSquareOff } from "lucide-react";
import { UI } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";

export function SmsPreferencesCard() {
  const { isFa } = useLanguage();
  const { toast } = useToast();
  const ui = UI.me as Record<string, string>;

  const [smsOptOut, setSmsOptOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = isFa
    ? ui.sms_opt_out_title_fa ?? "تنظیمات پیامک تبلیغاتی"
    : ui.sms_opt_out_title_en ?? "SMS Preferences";
  const desc = isFa
    ? ui.sms_opt_out_desc_fa ??
      "با فعال‌کردن این گزینه، پیامک‌های تبلیغاتی و کمپین‌های بایت برای شما ارسال نمی‌شود. پیامک‌های امنیتی (کد ورود) و وضعیت سفارش‌ها همچنان فعال می‌مانند."
    : ui.sms_opt_out_desc_en ??
      "Opt out of marketing and promotional SMS campaigns. Transactional OTP and order shipping SMS remain active.";
  const toggleLabel = isFa
    ? ui.sms_opt_out_label_fa ?? "عدم دریافت پیامک تبلیغاتی"
    : ui.sms_opt_out_label_en ?? "Opt out of marketing SMS";
  const savedLabel = isFa
    ? ui.sms_opt_out_saved_fa ?? "تنظیمات پیامک ذخیره شد."
    : ui.sms_opt_out_saved_en ?? "SMS preferences saved.";
  const errorLabel = isFa
    ? ui.sms_opt_out_error_fa ?? "ذخیره تنظیمات پیامک ناموفق بود."
    : ui.sms_opt_out_error_en ?? "Could not update SMS preferences.";

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const res = await fetch("/api/me/sms-preferences", { cache: "no-store" });
        if (!res.ok) throw new Error(`sms_pref_${res.status}`);
        const data = (await res.json()) as { smsOptOut?: boolean };
        if (alive) {
          setSmsOptOut(Boolean(data.smsOptOut));
          setError(null);
        }
      } catch {
        if (alive) setError(errorLabel);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [errorLabel]);

  async function onToggle(nextValue: boolean) {
    const previous = smsOptOut;
    setSmsOptOut(nextValue);
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/me/sms-preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ smsOptOut: nextValue }),
      });
      if (!res.ok) throw new Error(`sms_pref_patch_${res.status}`);
      const data = (await res.json()) as { smsOptOut?: boolean };
      setSmsOptOut(Boolean(data.smsOptOut));
      toast({ title: savedLabel });
    } catch {
      setSmsOptOut(previous);
      setError(errorLabel);
      toast({ title: errorLabel, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-label={title}
      className="space-y-3 rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-ink">
          <MessageSquareOff className="h-4 w-4 text-brand-deep" aria-hidden />
          <h3>{title}</h3>
        </div>
        {(loading || saving) && (
          <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />
        )}
      </div>

      <p className="text-xs leading-6 text-ink-soft">{desc}</p>

      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-base border-2 border-line bg-cream px-3 py-2.5">
        <span className="text-xs font-bold text-ink">{toggleLabel}</span>
        <Switch
          checked={smsOptOut}
          disabled={loading || saving}
          aria-label={toggleLabel}
          onCheckedChange={(checked) => void onToggle(checked)}
        />
      </label>

      {error && (
        <p role="alert" className="text-xs text-brand-deep">
          {error}
        </p>
      )}
    </section>
  );
}
