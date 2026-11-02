"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, KeyRound, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/context/language-context";
import { cn } from "@/lib/utils";
import { isValidNewPassword } from "@/lib/password-policy";

/** /reset-password?token=… — consumes a single-use recovery token server-side. */
function ResetForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const { isFa, dir } = useLanguage();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const copy = isFa
    ? {
        formLabel: "تعیین رمز جدید",
        title: "تعیین رمز جدید",
        successTitle: "رمز به‌روز شد",
        success: "رمز جدید ذخیره شد و نشست‌های قبلی بسته شدند. حالا با رمز جدید وارد شوید.",
        noTokenTitle: "لینک بازیابی لازم است",
        noToken: "توکن بازیابی در این نشانی نیست یا لینک کامل باز نشده است. برای دریافت لینک تازه، ایمیل حساب را وارد کنید.",
        recover: "دریافت لینک بازیابی",
        back: "بازگشت به ورود",
        password: "رمز جدید (حداقل ۸ نویسه)",
        confirm: "تکرار رمز جدید",
        show: "نمایش رمز",
        hide: "پنهان‌کردن رمز",
        submit: "ذخیرهٔ رمز جدید",
        busy: "در حال ذخیره…",
        weak: "رمز باید دست‌کم ۸ نویسه داشته باشد و از ۷۲ بایت بیشتر نشود.",
        mismatch: "تکرار رمز با رمز جدید یکسان نیست.",
        rateLimit: "تلاش‌های زیادی ثبت شده است. کمی بعد دوباره امتحان کنید.",
        expired: "این لینک نامعتبر یا منقضی شده است. لینک تازه‌ای درخواست کنید.",
        failed: "رمز ذخیره نشد. کمی بعد دوباره تلاش کنید.",
        network: "اتصال برقرار نشد. وضعیت اینترنت را بررسی و دوباره تلاش کنید.",
      }
    : {
        formLabel: "Set a new password",
        title: "Set a new password",
        successTitle: "Password updated",
        success: "Your new password was saved and previous sessions were closed. Sign in with the new password.",
        noTokenTitle: "Recovery link required",
        noToken: "This address has no recovery token, or the link was not opened completely. Enter your account email to request a new link.",
        recover: "Request a recovery link",
        back: "Back to sign in",
        password: "New password (at least 8 characters)",
        confirm: "Confirm new password",
        show: "Show password",
        hide: "Hide password",
        submit: "Save new password",
        busy: "Saving…",
        weak: "Password must be at least 8 characters and no more than 72 bytes.",
        mismatch: "The passwords do not match.",
        rateLimit: "Too many attempts. Please try again shortly.",
        expired: "This link is invalid or expired. Request a new one.",
        failed: "Password was not saved. Please try again shortly.",
        network: "Could not connect. Check your connection and try again.",
      };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isValidNewPassword(password)) {
      setError(copy.weak);
      return;
    }
    if (password !== confirm) {
      setError(copy.mismatch);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json()) as {
        error?: string;
        message_fa?: string;
        message_en?: string;
      };
      if (res.ok) {
        setDone(true);
      } else if (res.status === 429) {
        setError(copy.rateLimit);
      } else if (data.error === "invalid_or_expired") {
        setError((isFa ? data.message_fa : data.message_en) ?? copy.expired);
      } else {
        setError(copy.failed);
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
            BYTE.ID · RESET
          </span>
        </div>

        {done ? (
          <div className="space-y-3 border-2 border-leaf-deep bg-surface p-6 shadow-hard" role="status">
            <h1 className="font-display text-xl font-bold text-leaf-deep">{copy.successTitle}</h1>
            <p className="text-sm leading-7 text-ink">{copy.success}</p>
            <Link
              href="/login"
              className="inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              {copy.back}
            </Link>
          </div>
        ) : !token ? (
          <div className="surface-raised space-y-4 p-6" role="alert">
            <h1 className="font-display text-xl font-bold">{copy.noTokenTitle}</h1>
            <p className="text-sm leading-7 text-ink-soft">{copy.noToken}</p>
            <Link
              href="/forgot-password"
              className="inline-flex min-h-11 items-center justify-center border-2 border-ink bg-brand px-4 py-2 text-sm font-bold text-ink shadow-hard-sm transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {copy.recover}
            </Link>
            <div>
              <Link href="/login" className="text-sm font-semibold text-brand-deep underline underline-offset-4">
                {copy.back}
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="surface-raised space-y-4 p-6" aria-label={copy.formLabel}>
            <h1 className="font-display text-xl font-bold">{copy.title}</h1>
            <div className="space-y-1.5">
              <Label htmlFor="rp-pw" className="text-sm font-semibold">{copy.password}</Label>
              <div className="relative">
                <Input
                  id="rp-pw"
                  dir="ltr"
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  maxLength={72}
                  className={cn(inputCls, "pe-10 font-mono")}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? copy.hide : copy.show}
                  aria-pressed={showPw}
                  className="absolute end-2 top-1/2 -translate-y-1/2 rounded-sm p-2 text-ink-soft hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
                >
                  {showPw ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rp-confirm" className="text-sm font-semibold">{copy.confirm}</Label>
              <Input
                id="rp-confirm"
                dir="ltr"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={8}
                maxLength={72}
                className={cn(inputCls, "font-mono")}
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
          </form>
        )}
      </div>
    </div>
  );
}

export function ResetPasswordForm() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-cream" role="status" aria-live="polite">
          <LoaderCircle className="h-5 w-5 animate-spin text-ink-soft" aria-hidden />
          <span className="sr-only">Loading password reset</span>
        </div>
      }
    >
      <ResetForm />
    </Suspense>
  );
}
