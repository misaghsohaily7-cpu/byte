"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, MailCheck, RefreshCw } from "lucide-react";
import { RetroButton } from "@/components/retro/retro-button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/context/language-context";

type VerifyError = "invalid" | "rateLimit" | "emailUnavailable" | "server" | "network" | null;

function VerifyForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const initialEmail = params.get("email") ?? "";
  const { isFa, dir } = useLanguage();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<VerifyError>(null);
  const copy = isFa
    ? {
        title: "تأیید ایمیل",
        intro: "برای فعال‌شدن ورود، نشانی ایمیلت را تأیید کن.",
        verify: "تأیید ایمیل",
        verifying: "در حال بررسی لینک…",
        resend: "ارسال دوبارهٔ لینک",
        sending: "در حال بررسی…",
        sent: "درخواست بررسی شد. اگر حساب تأییدنشده‌ای با این ایمیل وجود داشته باشد و ارسال ایمیل فعال باشد، لینک تازه‌ای می‌رسد؛ این صفحه تحویل ایمیل را تأیید نمی‌کند.",
        done: "ایمیلت تأیید شد. حالا وارد شو.",
        login: "رفتن به ورود",
        missing: "لینک معتبر در این صفحه نیست؛ ایمیل ثبت‌نام را وارد کن تا درخواست لینک تازه بررسی شود.",
        invalid: "لینک معتبر نیست یا منقضی شده است. لینک تازه بگیر.",
        rateLimit: "تلاش‌های زیادی ثبت شده است. کمی بعد دوباره تلاش کنید.",
        emailUnavailable: "ارسال ایمیل تأیید فعلاً در دسترس نیست. بعداً دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.",
        server: "درخواست بررسی نشد. کمی بعد دوباره تلاش کنید.",
        network: "اتصال برقرار نشد. وضعیت اینترنت را بررسی و دوباره تلاش کنید.",
      }
    : {
        title: "Verify your email",
        intro: "Confirm your email address to enable password sign-in.",
        verify: "Verify email",
        verifying: "Checking the link…",
        resend: "Send a new link",
        sending: "Checking…",
        sent: "The request was checked. If an unverified account exists and email delivery is available, a new link may arrive; this page does not confirm delivery.",
        done: "Your email is verified. You can sign in now.",
        login: "Go to sign in",
        missing: "This page has no valid link. Enter your sign-up email to request a fresh one.",
        invalid: "This link is invalid or expired. Request a new one.",
        rateLimit: "Too many attempts. Please try again shortly.",
        emailUnavailable: "Email verification is currently unavailable. Try again later or contact support.",
        server: "The request could not be checked. Please try again shortly.",
        network: "Could not connect. Check your connection and try again.",
      };

  function responseError(status: number, code: string | undefined): Exclude<VerifyError, null> {
    if (status === 429 || code === "rate_limited") return "rateLimit";
    if (code === "email_unavailable" || status === 503) return "emailUnavailable";
    if (code === "invalid_or_expired" || code === "invalid_input") return "invalid";
    return "server";
  }

  async function verify() {
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(responseError(res.status, data.error));
        return;
      }
      setDone(true);
    } catch { setError("network"); }
    finally { setBusy(false); }
  }

  async function resend(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null); setSent(false);
    try {
      const res = await fetch("/api/auth/verification-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(responseError(res.status, data.error));
        return;
      }
      setSent(true);
    } catch { setError("network"); }
    finally { setBusy(false); }
  }

  return <main dir={dir} className="mx-auto flex min-h-[65vh] w-full max-w-lg flex-1 items-center px-4 py-14">
    <section className="w-full border-2 border-ink bg-surface p-6 shadow-hard sm:p-8">
      <div className="mb-5 flex items-center gap-3"><MailCheck className="h-6 w-6 text-brand" aria-hidden /><p dir="ltr" className="font-mono text-xs font-bold tracking-[.18em] text-ink-soft">BYTE.ID · EMAIL</p></div>
      <h1 className="font-display text-2xl font-bold">{copy.title}</h1>
      <p className="mt-3 leading-7 text-ink-soft">{done ? copy.done : copy.intro}</p>
      {error && <p role="alert" className="mt-4 border-2 border-brand bg-brand/10 p-3 text-sm">{copy[error]}</p>}
      {done ? <RetroButton asChild tone="primary" className="mt-6"><Link href="/login"><Check className="me-2 h-4 w-4" aria-hidden />{copy.login}</Link></RetroButton> : token ? <RetroButton type="button" onClick={verify} disabled={busy} tone="primary" className="mt-6">{busy ? copy.verifying : copy.verify}</RetroButton> : <>
        <p className="mt-4 text-sm leading-6 text-ink-soft">{copy.missing}</p>
        <form onSubmit={resend} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-start">
          <Input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setSent(false); setError(null); }} aria-label={isFa ? "ایمیل" : "Email"} className="min-w-0 border-2 border-ink bg-cream" />
          <RetroButton type="submit" disabled={busy || sent} tone="secondary" className="shrink-0">{busy ? copy.sending : <><RefreshCw className="me-2 h-4 w-4" aria-hidden />{copy.resend}</>}</RetroButton>
        </form>
        {sent && <p role="status" aria-live="polite" className="mt-3 border-s-2 border-leaf-deep ps-3 text-sm leading-6 text-ink-soft">{copy.sent}</p>}
      </>}
    </section>
  </main>;
}

export function VerifyEmailForm() {
  return <Suspense fallback={<div className="min-h-[65vh]" />}><VerifyForm /></Suspense>;
}
