"use client";

/**
 * UX1 — the ONE "go to the recipe" CTA for every calculator surface (tools
 * only — the in-recipe view never renders it). Full-width mustard card:
 * note line (e.g. "از دستور رسمی / FROM RECIPE"), FA title, mono EN line,
 * trailing direction-aware arrow. Real <Link>, .no-print.
 */

import Link from "next/link";
import { ArrowLeft, ArrowRight, ChefHat } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { cn } from "@/lib/utils";

export interface RecipeJumpProps {
  slug: string;
  /** UX2 — override the target (deep link to /recipes/{slug}/{variation}) */
  href?: string;
  titleFa: string;
  titleEn: string;
  /** optional thumbnail — decorative (title text carries the label) */
  image?: string | null;
  /** small mono kicker, e.g. "از دستور رسمی / FROM RECIPE" */
  note?: string;
  className?: string;
}

export function RecipeJump({ slug, href, titleFa, titleEn, image, note, className }: RecipeJumpProps) {
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <Link
      href={href ?? `/recipes/${slug}`}
      aria-label={isFa ? `رفتن به دستور ${titleFa}` : `Open recipe: ${titleEn}`}
      className={cn(
        "no-print group flex w-full items-center gap-3 border-2 border-ink bg-mustard px-4 py-3 text-ink-on-accent shadow-hard",
        /* D1 — full card PHYSICS (rest 4 · hover −2,−2,6 · press 2,2,2,
           edge pinned) via the shared .hover-lift, token durations;
           focus = the unified brand ring. Text on mustard stays ink. */
        "hover-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-cream",
        className,
      )}
    >
      {image ? (
        <img src={image} alt="" className="h-12 w-12 shrink-0 border-2 border-ink object-cover" />
      ) : (
        <span className="flex h-12 w-12 shrink-0 items-center justify-center border-2 border-ink bg-cream">
          <ChefHat className="h-6 w-6" aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        {note && (
          <span dir="ltr" className="block font-mono text-[9px] font-bold uppercase tracking-[0.25em] text-ink/70">
            {note}
          </span>
        )}
        <span dir="rtl" className="block truncate font-display text-lg font-bold leading-7">
          {titleFa}
        </span>
        <span dir="ltr" className="mt-0.5 block truncate font-mono text-[10px] uppercase tracking-widest text-ink/70">
          {titleEn}
        </span>
      </span>
      <Arrow className="h-5 w-5 shrink-0" aria-hidden />
    </Link>
  );
}
