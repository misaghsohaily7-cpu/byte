"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Check, MailCheck, RefreshCw } from "lucide-react";
import { RetroButton } from "@/components/retro/retro-button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/context/language-context";

function VerifyForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const initialEmail = params.get("email") ?? "";
  const { isFa, dir } = useLanguage();
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const copy = isFa
    ? { title: "تأیید ایمیل", intro: "برای فعال‌شدن ورود، نشانی ایمیلت را تأیید کن.", verify: "تأیید ایمیل", resend: "ارسال دوبارهٔ لینک", sent: "اگر حساب تأییدنشده‌ای با این ایمیل وجود داشته باشد، لینک تازه فرستاده شد.", done: "ایمیلت تأیید شد. حالا وارد شو.", login: "رفتن به ورود", missing: "لینک معتبر در این صفحه نیست؛ ایمیل ثبت‌نام را وارد کن تا لینک تازه بگیری.", error: "لینک نامعتبر یا منقضی شده است. لینک تازه بگیر." }
    : { title: "Verify your email", intro: "Confirm your email address to enable password sign-in.", verify: "Verify email", resend: "Send a new link", sent: "If an unverified account exists for this address, a fresh link has been sent.", done: "Your email is verified. You can sign in now.", login: "Go to sign in", missing: "This page has no valid link. Enter your sign-up email to request a new one.", error: "This link is invalid or expired. Request a new one." };

  async function verify() {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      if (!res.ok) throw new Error(copy.error);
      setDone(true);
    } catch (e) { setError(e instanceof Error ? e.message : copy.error); }
    finally { setBusy(false); }
  }

  async function resend(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const res = await fetch("/api/auth/verification-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      if (!res.ok) throw new Error(copy.error);
      setSent(true);
    } catch (e) { setError(e instanceof Error ? e.message : copy.error); }
    finally { setBusy(false); }
  }

  return <main dir={dir} className="mx-auto flex min-h-[65vh] w-full max-w-lg flex-1 items-center px-4 py-14">
    <section className="w-full border-2 border-ink bg-surface p-6 shadow-hard sm:p-8">
      <div className="mb-5 flex items-center gap-3"><MailCheck className="h-6 w-6 text-brand" aria-hidden /><p dir="ltr" className="font-mono text-xs font-bold tracking-[.18em] text-ink-soft">BYTE.ID · EMAIL</p></div>
      <h1 className="font-display text-2xl font-bold">{copy.title}</h1>
      <p className="mt-3 leading-7 text-ink-soft">{done ? copy.done : copy.intro}</p>
      {error && <p role="alert" className="mt-4 border-2 border-brand bg-brand/10 p-3 text-sm">{error}</p>}
      {done ? <RetroButton asChild tone="primary" className="mt-6"><Link href="/login"><Check className="me-2 h-4 w-4" aria-hidden />{copy.login}</Link></RetroButton> : token ? <RetroButton type="button" onClick={verify} disabled={busy} tone="primary" className="mt-6">{busy ? "…" : copy.verify}</RetroButton> : <>
        <p className="mt-4 text-sm leading-6 text-ink-soft">{copy.missing}</p>
        <form onSubmit={resend} className="mt-5 flex flex-col gap-3 sm:flex-row">
          <Input type="email" required maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label={isFa ? "ایمیل" : "Email"} className="min-w-0 border-2 border-ink bg-cream" />
          <RetroButton type="submit" disabled={busy || sent} tone="secondary" className="shrink-0"><RefreshCw className="me-2 h-4 w-4" aria-hidden />{sent ? copy.sent : copy.resend}</RetroButton>
        </form>
        {sent && <p role="status" className="mt-3 text-sm text-leaf-deep">{copy.sent}</p>}
      </>}
    </section>
  </main>;
}

export function VerifyEmailForm() {
  return <Suspense fallback={<div className="min-h-[65vh]" />}><VerifyForm /></Suspense>;
}
