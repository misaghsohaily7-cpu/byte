"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { UI, type Bilingual } from "@/data/client";
import { useLanguage } from "@/context/language-context";

const ui = UI.payments as Bilingual & Record<string, string>;

export interface LockedBlockProps {
  /** the SERVER-PROVIDED locked placeholder text (never real pro text) */
  text: string;
  /** compact variant inline in the METHOD timeline vs standalone panel */
  variant?: "step" | "panel";
}

/**
 * BYTE CLUB LOCKED.BLOCK (R5b Phase 3).
 * Rendered ONLY from server-sanitized data (`locked: true` steps /
 * `pro_notes_locked` variations). Honest by construction: the blurred
 * preview shows the locked PLACEHOLDER text, never the gated content —
 * the real text never reached the browser.
 *
 * Shape per the owner spec: 2-line blurred preview + pixel lock icon +
 * mono «PRO» chip + CTA «با BYTE CLUB بازش کن» → /club.
 */
export function LockedBlock({ text, variant = "step" }: LockedBlockProps) {
  const { t, isFa } = useLanguage();
  const cta = t(ui, "locked_cta");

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
            <span className="border-2 border-ink bg-mustard px-1.5 py-0.5 font-pixel text-[8px] leading-none text-ink">
              PRO
            </span>
            <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-ink-soft">
              {t(ui, "locked_badge")}
            </span>
          </div>
        </div>
      </div>

      {/* CTA — retro BUTTON floor ≥48 (D1), leads to /club */}
      <Link
        href="/club"
        className="btn-key mt-3 flex min-h-12 items-center justify-center gap-2 border-2 border-ink bg-brand px-4 py-2 text-center font-display text-sm font-bold text-surface transition-colors duration-[var(--dur-key)] hover:bg-brand-deep"
      >
        <Lock className="h-3.5 w-3.5" aria-hidden />
        {isFa ? "با BYTE CLUB بازش کن" : "Unlock with BYTE CLUB"}
      </Link>
      <span className="sr-only">{cta}</span>
    </div>
  );
}
