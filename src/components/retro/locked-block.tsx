"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import type { ContentAccessLevel } from "@/data/types";
import { UI, type Bilingual } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { RetroButton } from "@/components/retro/retro-button";

const ui = UI.payments as Bilingual & Record<string, string>;

export interface LockedBlockProps {
  /** the SERVER-PROVIDED locked placeholder text (never real pro text) */
  text: string;
  /** compact variant inline in the METHOD timeline vs standalone panel */
  level?: ContentAccessLevel;
  variant?: "step" | "panel";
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
export function LockedBlock({ text, level = "club", variant = "step" }: LockedBlockProps) {
  const { t, isFa } = useLanguage();
  const cta = t(ui, "locked_cta");
  const tier = level === "pro" ? "STUDIO" : "LAB";
  const tierCta = isFa ? `با BYTE ${tier} بازش کن` : `Unlock with BYTE ${tier}`;

  return (
    <div
      role="group"
      aria-label={cta}
      className={
        variant === "step"
          ? "mt-2 border-2 border-dashed border-ink bg-cream/60 p-[var(--sp-4)]"
          : "border-2 border-dashed border-ink bg-cream/60 p-[var(--sp-5)]"
      }
    >
      {/* 2-line blurred preview + lock badge */}
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-ink bg-ink text-mustard"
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
            <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-pixel text-[8px] leading-none text-ink-on-accent">
              {tier}
            </span>
            <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(ui, "locked_badge")}
            </span>
          </div>
        </div>
      </div>

      {/* CTA — retro BUTTON floor ≥48 (D1), leads to /club */}
      <RetroButton asChild tone="primary" className="mt-3 w-full">
        <Link href="/club">
          <Lock className="h-3.5 w-3.5" aria-hidden />
          {tierCta}
        </Link>
      </RetroButton>
      <span className="sr-only">{cta}</span>
    </div>
  );
}
