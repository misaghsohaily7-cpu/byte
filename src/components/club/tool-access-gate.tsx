"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, LockKeyhole, Wrench } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import type { ClubFeaturePolicy } from "@/lib/club-policy";

export function ToolAccessGate({ policy, title }: { policy: ClubFeaturePolicy; title: string }) {
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const unavailable = policy.status !== "active" || !policy.usageEnabled;
  const message = policy.status === "soon"
    ? (isFa ? "این ابزار به‌زودی در دسترس خواهد بود." : "This tool will be available soon.")
    : policy.status === "disabled" || !policy.usageEnabled
      ? (isFa ? "این ابزار موقتاً غیرفعال است." : "This tool is temporarily unavailable.")
      : isFa ? policy.lockMessageFa : policy.lockMessageEn;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-12 sm:px-6" dir={isFa ? "rtl" : "ltr"}>
      <section className="w-full border-2 border-ink bg-surface p-6 shadow-hard-md sm:p-9" role="status">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center border-2 border-ink bg-mustard text-ink"><LockKeyhole className="h-6 w-6" aria-hidden /></span>
          <div><p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">{unavailable ? (isFa ? "فعلاً در دسترس نیست" : "Not available") : (isFa ? "عضویت لازم است" : "Membership required")}</p><h1 className="mt-1 font-display text-2xl font-bold">{title}</h1></div>
        </div>
        <p className="mt-5 text-base leading-7 text-ink-soft">{message}</p>
        {!unavailable && <p className="mt-2 font-mono text-xs font-bold uppercase text-brand-deep">{policy.minAccessLevel === "pro" ? "BYTE STUDIO" : "BYTE LAB"}</p>}
        <div className="mt-6 flex flex-wrap gap-3">
          {!unavailable && policy.ctaFa && policy.ctaEn && <Link href="/club" className="pressable inline-flex min-h-11 items-center gap-2 border-2 border-ink bg-mustard px-4 py-2 font-bold text-ink">{isFa ? policy.ctaFa : policy.ctaEn}<Arrow className="h-4 w-4" aria-hidden /></Link>}
          <Link href="/tools" className="pressable inline-flex min-h-11 items-center gap-2 border-2 border-ink bg-surface px-4 py-2 font-bold text-ink"><Wrench className="h-4 w-4" aria-hidden />{isFa ? "بازگشت به ابزارها" : "Back to tools"}<Arrow className="h-4 w-4" aria-hidden /></Link>
        </div>
      </section>
    </main>
  );
}
