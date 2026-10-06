"use client";

import { Instagram } from "lucide-react";

import { formatFollowers } from "@/lib/creator-format";
import type { CreatorPublic } from "../creator-types";

/**
 * BOTTOM CTA (I3) — the closing "follow me" nudge after the grid. Instagram
 * is the creator's primary platform, so it is the ONLY action here.
 */
export function BottomCta({ creator }: { creator: CreatorPublic }) {
  const followers = formatFollowers(creator.instagramFollowers);
  const instagramUrl = `https://instagram.com/${creator.instagramHandle}`;
  return (
    <section className="border-t-2 border-ink bg-cream">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-4 px-4 py-12 text-center sm:px-6">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
          {"// KEEP.COOKING"}
        </p>
        <h2 dir="ltr" className="font-display text-2xl font-bold sm:text-3xl">Love these recipes?</h2>
        <p dir="ltr" className="max-w-[50ch] text-ink-soft">
          Follow{" "}
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-ink underline underline-offset-2 hover:text-brand-deep"
          >
            @{creator.instagramHandle}
          </a>{" "}
          on Instagram{followers ? ` (${followers})` : ""} for daily inspiration.
        </p>
        <a
          href={instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[48px] items-center justify-center gap-2 border-2 border-ink bg-ink px-6 font-mono text-xs font-bold uppercase tracking-widest text-cream shadow-hard-sm transition-colors hover:bg-ink-soft"
        >
          <Instagram className="h-4 w-4" aria-hidden /> Follow on Instagram
        </a>
      </div>
    </section>
  );
}
