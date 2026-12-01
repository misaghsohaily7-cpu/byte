"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, LockKeyhole, Wrench } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
    <div className="mx-auto flex w-full max-w-3xl flex-1 items-center px-4 py-12 sm:px-6" dir={isFa ? "rtl" : "ltr"}>
      <Card className="w-full" role="status">
        <CardContent className="p-6 sm:p-9">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-base border-2 border-border bg-mustard text-ink-on-accent shadow-hard-sm">
              <LockKeyhole className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
                {unavailable ? (isFa ? "فعلاً در دسترس نیست" : "Not available") : (isFa ? "عضویت لازم است" : "Membership required")}
              </p>
              <h1 className="mt-1 font-display text-2xl font-bold">{title}</h1>
            </div>
          </div>
          <p className="mt-5 text-base leading-7 text-ink-soft">{message}</p>
          {!unavailable && (
            <p className="mt-2 font-mono text-xs font-bold uppercase text-brand-deep">
              {policy.minAccessLevel === "pro" ? "BYTE STUDIO" : "BYTE LAB"}
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            {!unavailable && policy.ctaFa && policy.ctaEn && (
              <Button asChild variant="mustard">
                <Link href="/club">
                  {isFa ? policy.ctaFa : policy.ctaEn}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/tools">
                <Wrench className="h-4 w-4" aria-hidden />
                {isFa ? "بازگشت به ابزارها" : "Back to tools"}
                <Arrow className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
