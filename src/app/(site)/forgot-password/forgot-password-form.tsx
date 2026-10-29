"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * /forgot-password (R5a) — no email transport is configured yet. Development
 * links are logged for local use; production fails closed and never claims
 * that an email was sent. Rate limited 3/hour/email.
 */
export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const production = process.env.NODE_ENV === "production";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json()) as { error?: string; message_fa?: string };
      if (res.status === 429) {
        setError(data.message_fa ?? "تعداد درخواست‌ها زیاد است.");
      } else if (!res.ok) {
        setError("خطا — دوباره تلاش کنید.");
      } else {
        setDone(true);
      }
    } catch {
      setError("خطای شبکه — سرور در دسترس نیست.");
    } finally {
      setBusy(false);
    }
  }

  const inputCls = "h-10 border-2 border-ink bg-cream text-sm";

  return (
    <div
      dir="rtl"
      className="flex min-h-screen items-center justify-center bg-cream p-4 [font-family:var(--font-vazir),sans-serif]"
    >
      <div className="w-full max-w-sm">
        <div className="mb-4 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-brand" aria-hidden />
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-ink-soft" dir="ltr">
            BYTE.ID · RECOVER
          </span>
        </div>

        {done ? (
          <div className="space-y-3 border-2 border-leaf-deep bg-surface p-6 shadow-hard">
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest text-leaf-deep" dir="ltr">
              {production ? "REQUEST RECEIVED" : "RESET LINK GENERATED"}
            </h1>
            <p className="text-sm leading-7 text-ink">
              {production
                ? "اگر این ایمیل در سیستم ثبت شده باشد، درخواست دریافت شد. سرویس ارسال ایمیل هنوز برای این محیط فعال نشده؛ برای بازیابی رمز با پشتیبانی سایت تماس بگیرید."
                : <>اگر ایمیل در سیستم ثبت شده باشد، <strong>لینک بازیابی در لاگ سرور ساخته شد</strong>. فعلاً سرویس ایمیلی نداریم — مدیر سایت لینک را از لاگ برمی‌دارد (<code dir="ltr" className="font-mono text-[11px]">dev.log</code>).</>}
            </p>
            {!production && (
              <p className="font-mono text-[10px] leading-relaxed text-ink-soft">
                لینک ۳۰ دقیقه اعتبار دارد و فقط یک بار قابل استفاده است.
              </p>
            )}
            <Link
              href="/login"
              className="inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              ← بازگشت به ورود
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4 surface-raised p-6" aria-label="بازیابی رمز عبور">
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest" dir="ltr">
              FORGOT PASSWORD
            </h1>
            <p className="text-xs leading-6 text-ink-soft">
              {production
                ? "ایمیل حساب را وارد کنید. تا زمان فعال‌شدن ارسال ایمیل، بازیابی خودکار در دسترس نیست و پیام موفقیت فقط برای جلوگیری از افشای وجود حساب نمایش داده می‌شود."
                : "ایمیل حساب را وارد کنید تا لینک بازیابی ساخته شود. لینک ۳۰ دقیقه اعتبار دارد و فقط یک بار کار می‌کند."}
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="fp-email" className="font-mono text-xs uppercase tracking-wider">
                ایمیل
              </Label>
              <Input
                id="fp-email"
                type="email"
                dir="ltr"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={cn(inputCls, "text-left font-mono")}
              />
            </div>
            {error && (
              <p role="alert" className="border-2 border-brand bg-brand/10 p-2 text-xs text-brand-deep">
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={busy}
              className="h-10 w-full border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "ساخت لینک بازیابی"}
            </Button>
            <p className="border-t-2 border-line pt-3 text-center text-xs">
              <Link href="/login" className="text-ink-soft underline hover:text-ink">
                رمز را یادم آمد — ورود
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
