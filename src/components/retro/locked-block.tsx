"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import type { ContentAccessLevel } from "@/data/types";
import { UI, type Bilingual } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";

const ui = UI.payments as Bilingual & Record<string, string>;

export interface LockedBlockProps {
  /** the SERVER-PROVIDED locked placeholder text (never real pro text) */
  text: string;
  /** compact variant inline in the METHOD timeline vs standalone panel */
  level?: ContentAccessLevel;
  variant?: "step" | "panel";
  fromSlug?: string;
  valueHint?: string;
}

/**
 * Membership-gated placeholder block (R5b Phase 3).
 * Rendered ONLY from server-sanitized data (`locked: true` steps /
 * `pro_notes_locked` variations). Honest by construction: the blurred
 * preview shows the locked PLACEHOLDER text, never the gated content —
 * the real text never reached the browser.
 *
 * Shape per the owner spec: 2-line blurred preview + pixel lock icon +
 * Tier-specific LAB/STUDIO chip and CTA → /club.
 */
export function LockedBlock({ text, level = "club", variant = "step", fromSlug, valueHint }: LockedBlockProps) {
  const { t, isFa } = useLanguage();
  const cta = t(ui, "locked_cta");
  const tier = level === "pro" ? "STUDIO" : "LAB";
  const tierCta = isFa ? `با BYTE ${tier} بازش کن` : `Unlock with BYTE ${tier}`;
  const clubHref = fromSlug ? `/club?from=${encodeURIComponent(fromSlug)}` : "/club";

  return (
    <Surface
      variant="dashed"
      role="group"
      aria-label={cta}
      className={
        variant === "step"
          ? "mt-2 bg-cream/60 p-[var(--sp-4)]"
          : "bg-cream/60 p-[var(--sp-5)]"
      }
    >
      {/* 2-line blurred preview + lock badge */}
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-base border-2 border-border bg-ink text-mustard"
        >
          <Lock className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <p
            aria-hidden
            className="select-none blur-[3px] leading-7 text-ink-soft"
            style={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {text}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="mustard" size="xs" dir="ltr" className="font-pixel text-[9px] leading-normal">
              {tier}
            </Badge>
            <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(ui, "locked_badge")}
            </span>
            {valueHint && (
              <span className="text-xs font-medium text-ink-soft">· {valueHint}</span>
            )}
          </div>
        </div>
      </div>

      {/* CTA — Neobrutalism Button floor ≥44, leads to /club */}
      <Button asChild className="mt-3 w-full">
        <Link href={clubHref}>
          <Lock className="h-3.5 w-3.5" aria-hidden />
          {tierCta}
        </Link>
      </Button>
      <span className="sr-only">{cta}</span>
    </Surface>
  );
}
