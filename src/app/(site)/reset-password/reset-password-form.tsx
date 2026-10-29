"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Eye, EyeOff, KeyRound, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { isValidNewPassword } from "@/lib/password-policy";

/**
 * /reset-password?token=… (R5a) — new password form. Single-use token is
 * consumed server-side; success sends the user to /login.
 */
function ResetForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isValidNewPassword(password)) {
      setError("رمز جدید حداقل ۸ کاراکتر است.");
      return;
    }
    if (password !== confirm) {
      setError("تکرار رمز مطابقت ندارد.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json()) as { error?: string; message_fa?: string };
      if (res.ok) {
        setDone(true);
      } else {
        setError(data.message_fa ?? "لینک نامعتبر است یا منقضی شده.");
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
            BYTE.ID · RESET
          </span>
        </div>

        {done ? (
          <div className="space-y-3 border-2 border-leaf-deep bg-surface p-6 shadow-hard">
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest text-leaf-deep" dir="ltr">
              PASSWORD UPDATED
            </h1>
            <p className="text-sm leading-7 text-ink">
              رمز جدید ذخیره شد. همهٔ نشست‌های قدیمی روی بخش‌های حساس بسته شد —
              حالا با رمز جدید وارد شوید.
            </p>
            <Link
              href="/login"
              className="inline-block border-2 border-ink bg-ink px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm hover:bg-ink-soft"
            >
              ورود با رمز جدید
            </Link>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4 surface-raised p-6" aria-label="تعیین رمز جدید">
            <h1 className="font-mono text-sm font-bold uppercase tracking-widest" dir="ltr">
              SET NEW PASSWORD
            </h1>
            {!token && (
              <p role="alert" className="border-2 border-brand bg-brand/10 p-2 text-xs text-brand-deep">
                توکن بازیابی در لینک نیست — از صفحهٔ بازیابی دوباره شروع کنید.
              </p>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="rp-pw" className="font-mono text-xs uppercase tracking-wider">
                رمز جدید (حداقل ۸)
              </Label>
              <div className="relative">
                <Input
                  id="rp-pw"
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  maxLength={72}
                  className={cn(inputCls, "pl-10 font-mono")}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "پنهان" : "نمایش"}
                  className="absolute left-2 top-1/2 -translate-y-1/2 p-1 text-ink-soft hover:text-ink"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rp-confirm" className="font-mono text-xs uppercase tracking-wider">
                تکرار رمز جدید
              </Label>
              <Input
                id="rp-confirm"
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
              disabled={busy || !token}
              className="h-10 w-full border-2 border-ink bg-brand-deep font-mono text-xs font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden /> : "ذخیرهٔ رمز جدید"}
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
        <div className="flex min-h-screen items-center justify-center bg-cream">
          <LoaderCircle className="h-5 w-5 animate-spin text-ink-soft" aria-hidden />
        </div>
      }
    >
      <ResetForm />
    </Suspense>
  );
}
