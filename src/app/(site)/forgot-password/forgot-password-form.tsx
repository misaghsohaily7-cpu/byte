"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/context/language-context";
import { cn } from "@/lib/utils";

/**
 * Password recovery stays enumeration-safe. The endpoint intentionally gives
 * the same success response whether or not the account exists. Production
 * email delivery is not configured yet; development uses an in-memory sink.
 */
export function ForgotPasswordForm() {
  const { isFa, dir } = useLanguage();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const production = process.env.NODE_ENV === "production";

  const copy = isFa
    ? {
        formLabel: "بازیابی رمز عبور",
        title: "بازیابی رمز عبور",
        intro: production
          ? "ایمیل را وارد کنید. این صفحه وجود حساب یا امکان ارسال ایمیل بازیابی را تأیید نمی‌کند؛ اگر ایمیلی نرسید، با پشتیبانی تماس بگیرید."
          : "ایمیل را وارد کنید. ایمیل واقعی در این محیط ارسال نمی‌شود و این صفحه وجود حساب یا ثبت درخواست را تأیید نمی‌کند.",
        email: "ایمیل",
        submit: "درخواست بازیابی",
        busy: "در حال بررسی…",
        rateLimit: "درخواست‌های زیادی ثبت شده است. یک ساعت دیگر دوباره تلاش کنید.",
        failed: "درخواست پردازش نشد. کمی بعد دوباره تلاش کنید.",
        network: "اتصال برقرار نشد. وضعیت اینترنت را بررسی و دوباره تلاش کنید.",
        successTitle: "درخواست دریافت شد",
        success: production
          ? "اگر این ایمیل به حساب واجد شرایطی تعلق داشته باشد و بازیابی ایمیل در دسترس باشد، لینک ارسال می‌شود. این پیام وجود حساب یا تحویل ایمیل را تأیید نمی‌کند؛ اگر ایمیلی نرسید، با پشتیبانی تماس بگیرید."
          : "اگر حساب واجد شرایطی وجود داشته باشد، درخواست بررسی شده است. ایمیل واقعی در این محیط ارسال نمی‌شود و این پیام وجود حساب یا تحویل ایمیل را تأیید نمی‌کند.",
        back: "بازگشت به ورود",
        remembered: "رمز را به یاد آوردم — ورود",
      }
    : {
        formLabel: "Password recovery",
        title: "Recover your password",
        intro: production
          ? "Enter your email. This page does not confirm whether an account exists or recovery email can be delivered. Contact support if no email arrives."
          : "Enter your email. Real email is not sent in this environment, and this page does not confirm account existence or that a request was stored.",
        email: "Email",
        submit: "Request recovery",
        busy: "Checking…",
        rateLimit: "Too many requests. Please try again in an hour.",
        failed: "The request could not be processed. Please try again shortly.",
        network: "Could not connect. Check your connection and try again.",
        successTitle: "Request received",
        success: production
          ? "If this email belongs to an eligible account and recovery email is available, a link will be sent. This message does not confirm account existence or delivery. Contact support if no email arrives."
          : "If an eligible account exists, the request was checked. Real email is not sent in this environment, and this message does not confirm account existence or delivery.",
        back: "Back to sign in",
        remembered: "Remembered your password? Sign in",
      };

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
      const data = (await res.json()) as {
        error?: string;
        message_fa?: string;
        message_en?: string;
      };
      if (res.status === 429) {
        setError((isFa ? data.message_fa : data.message_en) ?? copy.rateLimit);
      } else if (!res.ok) {
        setError(copy.failed);
      } else {
        setDone(true);
      }
    } catch {
      setError(copy.network);
    } finally {
      setBusy(false);
    }
  }

  const inputCls = "h-10 border-2 border-ink bg-cream text-sm";

  return (
    <div
      dir={dir}
      lang={isFa ? "fa" : "en"}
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
          <div className="space-y-3 border-2 border-leaf-deep bg-surface p-6 shadow-hard" role="status">
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest text-leaf-deep" dir="ltr">
              {copy.successTitle}
            </h1>
            <p className="text-sm leading-7 text-ink">{copy.success}</p>
            <Link
              href="/login"
              className="inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              {copy.back}
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="surface-raised space-y-4 p-6" aria-label={copy.formLabel}>
            <h1 className="font-display text-xl font-bold">{copy.title}</h1>
            <p className="text-xs leading-6 text-ink-soft">{copy.intro}</p>
            <div className="space-y-1.5">
              <Label htmlFor="fp-email" className="text-sm font-semibold">
                {copy.email}
              </Label>
              <Input
                id="fp-email"
                type="email"
                dir="ltr"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={254}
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
              className="h-11 w-full border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {busy ? (
                <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
                  <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden />
                  {copy.busy}
                </span>
              ) : copy.submit}
            </Button>
            <p className="border-t-2 border-line pt-3 text-center text-xs">
              <Link href="/login" className="text-ink-soft underline hover:text-ink">
                {copy.remembered}
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
