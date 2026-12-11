"use client";

import { useState } from "react";
import { Check, Copy, Globe, Save, Smartphone } from "lucide-react";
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
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { smsProviders, type SmsAuthConfig, type SmsProvider } from "@/lib/sms/config";

export function AuthProvidersAdmin({
  initialSmsConfig,
  smsKeyConfigured,
  googleConfigured,
}: {
  initialSmsConfig: SmsAuthConfig;
  smsKeyConfigured: boolean;
  googleConfigured: boolean;
}) {
  const { dir, isFa, text } = useAdminLang();
  const { toast } = useToast();
  const [sms, setSms] = useState<SmsAuthConfig>(initialSmsConfig);
  const [saving, setSaving] = useState(false);
  const [copiedCallback, setCopiedCallback] = useState(false);

  async function saveSms() {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/sms-auth", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sms),
      });
      if (!res.ok) {
        throw new Error(
          text("مقادیر را بررسی کنید (آدرس وب‌هوک در صورت ثبت باید با https:// شروع شود).", "Check values (webhook URL must start with https://)."),
        );
      }
      const data = (await res.json()) as { config: SmsAuthConfig };
      setSms(data.config);
      toast({
        title: text("تنظیمات ورود پیامکی ذخیره شد.", "SMS authentication settings saved."),
      });
    } catch (error) {
      toast({
        title: error instanceof Error ? error.message : text("ذخیره تنظیمات ناموفق بود.", "Save failed."),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  }

  async function copyGoogleCallback() {
    const callbackUrl = `${typeof window !== "undefined" ? window.location.origin : ""}/api/auth/callback/google`;
    try {
      await navigator.clipboard.writeText(callbackUrl);
      setCopiedCallback(true);
      setTimeout(() => setCopiedCallback(false), 2000);
      toast({ title: text("آدرس Callback کپی شد", "Callback URL copied") });
    } catch {
      toast({ title: text("کپی ناموفق بود", "Copy failed"), variant: "destructive" });
    }
  }

  const providerLabels: Record<SmsProvider, { fa: string; en: string }> = {
    dev_local: { fa: "حالت تست محلی (نمایش کد روی فرم توسعه)", en: "Local Test Mode (dev preview code)" },
    kavenegar: { fa: "کاوه‌نگار (Kavenegar Lookup)", en: "Kavenegar" },
    sms_ir: { fa: "SMS.ir (ارسال سریع وریفای)", en: "SMS.ir" },
    melipayamak: { fa: "ملی‌پیامک (الگوی اشتراکی)", en: "Melipayamak" },
    custom_webhook: { fa: "وب‌هوک دلخواه (HTTPS Webhook)", en: "Custom HTTPS Webhook" },
  };

  return (
    <Surface variant="raised" dir={dir} data-number-locale={isFa ? undefined : "latin"} className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-ink sm:text-lg">
            <Smartphone className="size-4 text-brand-deep" aria-hidden />
            {text("تنظیمات ورود پیامکی (SMS OTP) و گوگل", "SMS OTP & Google Sign-In")}
          </h2>
          <p className="mt-0.5 text-xs text-ink-soft">
            {text(
              "مدیریت ثبت‌نام و ورود کاربران با کد یک‌بارمصرف موبایل، درگاه پیامکی و وضعیت ورود گوگل",
              "Configure mobile OTP login/registration, SMS gateway provider, and Google OAuth readiness.",
            )}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 font-body text-xs font-bold">
          <Switch checked={sms.enabled} onCheckedChange={(enabled) => setSms((c) => ({ ...c, enabled }))} />
          <span>{text("ورود با پیامک فعال", "SMS Login Enabled")}</span>
        </label>
      </div>

      {/* Status strip for env secrets */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-2 rounded-base border border-border/40 bg-cream p-3 text-xs">
          <div>
            <p className="font-bold text-ink">{text("کلید درگاه پیامک (SMS_API_KEY)", "SMS Gateway Key (SMS_API_KEY)")}</p>
            <p className="mt-0.5 text-[11px] text-ink-soft">
              {sms.provider === "dev_local"
                ? text("در حالت تست محلی کد داخل صفحه لاگین نمایش داده می‌شود.", "Dev mode shows code directly on login form.")
                : text("برای کاوه‌نگار / SMS.ir / ملی‌پیامک روی سرور لازم است.", "Required in server env for live SMS providers.")}
            </p>
          </div>
          <Badge variant={smsKeyConfigured ? "success" : "mustard"} size="xs">
            {smsKeyConfigured ? text("تنظیم‌شده", "Configured") : text("ست نشده", "Not set")}
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-base border border-border/40 bg-cream p-3 text-xs">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-bold text-ink">
              <Globe className="size-3.5 text-brand-deep" aria-hidden />
              {text("ورود با گوگل (Google OAuth)", "Google OAuth")}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-ink-soft" dir="ltr">
              /api/auth/callback/google
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Badge variant={googleConfigured ? "success" : "muted"} size="xs">
              {googleConfigured ? text("متصل", "Active") : text("نیازمند Env", "Needs Env")}
            </Badge>
            <Button type="button" variant="outline" size="xs" onClick={copyGoogleCallback} className="gap-1 font-body text-[11px]">
              {copiedCallback ? <Check className="size-3" aria-hidden /> : <Copy className="size-3" aria-hidden />}
              {text("کپی Callback", "Callback")}
            </Button>
          </div>
        </div>
      </div>

      {/* SMS fields */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1 font-body text-xs font-bold">
          <span>{text("درگاه ارسال پیامک", "SMS Provider")}</span>
          <Select value={sms.provider} onValueChange={(v) => setSms((c) => ({ ...c, provider: v as SmsProvider }))}>
            <SelectTrigger className="bg-cream font-body text-xs font-semibold">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {smsProviders.map((p) => (
                <SelectItem key={p} value={p} className="font-body text-xs">
                  {text(providerLabels[p].fa, providerLabels[p].en)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <label className="space-y-1 font-body text-xs font-bold">
          <span>{text("نام یا کد پترن / الگو", "Template Name / ID")}</span>
          <Input
            dir="ltr"
            value={sms.templateName}
            onChange={(e) => setSms((c) => ({ ...c, templateName: e.target.value }))}
            placeholder="byte-otp"
            className="bg-cream font-mono text-xs"
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          <span>{text("شماره خط فرستنده (اختیاری)", "Sender Line (optional)")}</span>
          <Input
            dir="ltr"
            value={sms.senderNumber}
            onChange={(e) => setSms((c) => ({ ...c, senderNumber: e.target.value }))}
            placeholder="1000xxxx"
            className="bg-cream font-mono text-xs"
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          <span>{text("اعتبار کد تایید (ثانیه)", "OTP Expiry (seconds)")}</span>
          <Input
            dir="ltr"
            type="number"
            min={60}
            max={600}
            value={sms.otpTtlSeconds}
            onChange={(e) => setSms((c) => ({ ...c, otpTtlSeconds: Number(e.target.value) || 180 }))}
            className="bg-cream font-mono text-xs"
          />
        </label>

        <label className="space-y-1 font-body text-xs font-bold">
          <span>{text("فاصله ارسال مجدد (ثانیه)", "Resend Cooldown (seconds)")}</span>
          <Input
            dir="ltr"
            type="number"
            min={30}
            max={180}
            value={sms.resendCooldownSeconds}
            onChange={(e) => setSms((c) => ({ ...c, resendCooldownSeconds: Number(e.target.value) || 60 }))}
            className="bg-cream font-mono text-xs"
          />
        </label>

        <div className="flex items-end">
          <label className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-base border border-border/40 bg-cream px-3 py-2 font-body text-xs font-bold">
            <span>{text("ساخت خودکار کاربر جدید با پیامک", "Allow new user signup via SMS")}</span>
            <Switch
              size="sm"
              checked={sms.allowNewRegistration}
              onCheckedChange={(allowNewRegistration) => setSms((c) => ({ ...c, allowNewRegistration }))}
            />
          </label>
        </div>
      </div>

      {sms.provider === "custom_webhook" && (
        <label className="block space-y-1 font-body text-xs font-bold">
          <span>{text("آدرس وب‌هوک ارسال پیامک (حتماً با https://)", "Custom SMS Webhook URL (https://)")}</span>
          <Input
            dir="ltr"
            value={sms.customWebhookUrl}
            onChange={(e) => setSms((c) => ({ ...c, customWebhookUrl: e.target.value }))}
            placeholder="https://sms.example.com/otp"
            className="bg-cream font-mono text-xs"
          />
        </label>
      )}

      <div className="flex justify-end border-t border-line pt-3">
        <Button type="button" variant="success" size="sm" disabled={saving} onClick={() => void saveSms()} className="gap-2 font-body text-xs font-bold">
          <Save className="size-4" aria-hidden />
          {saving ? text("در حال ذخیره…", "Saving…") : text("ذخیره تنظیمات پیامک", "Save SMS Settings")}
        </Button>
      </div>
    </Surface>
  );
}
