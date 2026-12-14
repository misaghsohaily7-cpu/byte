"use client";

import { useState } from "react";
import Link from "next/link";
import { LockKeyhole, Sparkles, X } from "lucide-react";
import type { ContentAccessLevel, LockedPreviewSummary } from "@/data/types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";

function buildSummaryHighlights(
  summary: LockedPreviewSummary | undefined,
  isFa: boolean,
): string[] {
  if (!summary) return [];
  const items: string[] = [];
  if (summary.step_count && summary.step_count > 0) {
    const count = summary.step_count.toLocaleString(isFa ? "fa-IR" : "en-US");
    items.push(isFa ? `${count} مرحلهٔ اجرایی` : `${count} guided steps`);
  }
  if (summary.pro_tip_count && summary.pro_tip_count > 0) {
    const count = summary.pro_tip_count.toLocaleString(isFa ? "fa-IR" : "en-US");
    items.push(isFa ? `${count} نکتهٔ تخصصی` : `${count} pro tips`);
  }
  if (summary.has_pro_notes) {
    items.push(isFa ? "یادداشت حرفه‌ای سرآشپز" : "Chef pro notes");
  }
  if (summary.has_troubleshooting) {
    items.push(isFa ? "راهنمای عیب‌یابی" : "Troubleshooting guide");
  }
  if (summary.paragraph_count && summary.paragraph_count > 0) {
    const count = summary.paragraph_count.toLocaleString(isFa ? "fa-IR" : "en-US");
    items.push(isFa ? `${count} بخش تحلیل و توضیح` : `${count} deep-dive sections`);
  }
  if (summary.takeaways_count && summary.takeaways_count > 0) {
    const count = summary.takeaways_count.toLocaleString(isFa ? "fa-IR" : "en-US");
    items.push(isFa ? `${count} نکتهٔ کلیدی` : `${count} key takeaways`);
  }
  return items;
}

export function AccessPaywall({
  level = "club",
  isFa,
  fromSlug,
  summary,
  showStickyBar = true,
}: {
  level?: ContentAccessLevel;
  isFa: boolean;
  fromSlug?: string;
  summary?: LockedPreviewSummary;
  showStickyBar?: boolean;
}) {
  const [stickyDismissed, setStickyDismissed] = useState(false);
  const pro = level === "pro";
  const highlights = buildSummaryHighlights(summary, isFa);
  const stickySummary = highlights.slice(0, 2).join(" · ");
  const clubHref = fromSlug ? `/club?from=${encodeURIComponent(fromSlug)}` : "/club";
  const tierLabel = pro ? "BYTE STUDIO" : "BYTE LAB";

  return (
    <>
      <Surface asChild variant="raised" className="mx-auto w-full max-w-3xl p-6 text-start md:p-8">
        <aside dir={isFa ? "rtl" : "ltr"}>
          <div className="flex items-start gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-base border-2 border-border bg-mustard shadow-hard-sm">
              <LockKeyhole className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-xl font-bold">
                {isFa ? (pro ? "محتوای BYTE STUDIO" : "محتوای BYTE LAB") : (pro ? "BYTE STUDIO content" : "BYTE LAB content")}
              </p>
              <p className="mt-2 leading-7 text-ink-soft">
                {isFa
                  ? "عنوان و معرفی این محتوا برای همه قابل مشاهده است؛ برای دیدن آموزش کامل، سطح عضویت مناسب را انتخاب کنید."
                  : "The title and introduction are public. Choose the matching membership to read the complete guide."}
              </p>
              {highlights.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5" aria-label={isFa ? "آنچه با عضویت باز می‌شود" : "Included with membership"}>
                  {highlights.map((item) => (
                    <Badge key={item} variant="outline" size="xs" className="gap-1 bg-cream px-2 py-0.5 text-[11px] font-semibold text-ink">
                      <Sparkles className="size-3 text-brand-deep" aria-hidden />
                      {item}
                    </Badge>
                  ))}
                </div>
              )}
              <div
                aria-hidden
                className="mt-4 overflow-hidden rounded-base border-2 border-dashed border-border/50 bg-cream p-3"
              >
                <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-deep">
                  {isFa ? "پیش‌نمایش یادداشت سرآشپز و عیب‌یابی" : "Chef Note & Troubleshooting Preview"}
                </p>
                <p className="mt-1.5 select-none text-xs leading-6 text-ink/70 blur-[3px]">
                  {isFa
                    ? "کنترل دمای خمیر در رطوبت بالای ۶۸٪، نسبت دقیق مخمر به آرد و نقطهٔ برش ایده‌آل…"
                    : "Controlling dough temperature above 68% hydration, exact yeast balance, and fermentation cut-off…"}
                </p>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Button asChild className="text-xs">
                  <Link href={clubHref}>{isFa ? "باز کردن با عضویت کلاب" : "Unlock with BYTE Club"}</Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="text-xs">
                  <Link href="/tools">{isFa ? "مشاهده ابزارهای پیشرفته" : "Explore Pro Tools"}</Link>
                </Button>
              </div>
            </div>
          </div>
        </aside>
      </Surface>

      {showStickyBar && !stickyDismissed && (
        <div
          data-sticky-paywall=""
          dir={isFa ? "rtl" : "ltr"}
          className="no-print fixed inset-x-3 bottom-[4.5rem] z-30 mx-auto max-w-3xl rounded-base border-2 border-border bg-ink px-3.5 py-2.5 text-cream shadow-hard md:bottom-4"
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-base border border-border bg-mustard text-ink-on-accent">
              <LockKeyhole className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-mustard">
                {tierLabel}
              </p>
              <p className="truncate font-body text-xs font-medium text-cream/90">
                {stickySummary ||
                  (isFa
                    ? "برای دسترسی به متن کامل، عضویت بایت را فعال کنید."
                    : "Unlock full access with BYTE membership.")}
              </p>
            </div>
            <div className="ms-auto flex shrink-0 items-center gap-2">
              <Button asChild size="xs" variant="mustard" className="font-body text-xs font-bold">
                <Link href={clubHref}>
                  {isFa ? "فعال‌سازی عضویت" : "Unlock access"}
                </Link>
              </Button>
              <button
                type="button"
                onClick={() => setStickyDismissed(true)}
                aria-label={isFa ? "بستن نوار عضویت" : "Dismiss membership bar"}
                className="inline-flex size-7 items-center justify-center rounded-base border border-cream/25 text-cream/80 transition-colors hover:bg-cream/10 hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
