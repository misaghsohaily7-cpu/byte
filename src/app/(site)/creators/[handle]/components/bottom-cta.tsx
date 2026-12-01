"use client";

import { Instagram } from "lucide-react";
import { useLanguage } from "@/context/language-context";

import { formatFollowers } from "@/lib/creator-format";
import type { CreatorPublic } from "../creator-types";

/**
 * BOTTOM CTA (I3) — the closing "follow me" nudge after the grid. Instagram
 * is the creator's primary platform, so it is the ONLY action here.
 */
export function BottomCta({ creator }: { creator: CreatorPublic }) {
  const { isFa } = useLanguage();
  const followers = formatFollowers(creator.instagramFollowers);
  const instagramUrl = `https://instagram.com/${creator.instagramHandle}`;
  return (
    <section className="border-t-2 border-border bg-cream">
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-4 px-4 py-12 text-center sm:px-6">
        
        <h2 dir={isFa ? "rtl" : "ltr"} className="font-display text-2xl font-bold sm:text-3xl">{isFa ? "دستورهای بیشتر این سازنده" : "More from this creator"}</h2>
        <p dir={isFa ? "rtl" : "ltr"} className="max-w-[50ch] text-ink-soft">
          {isFa ? "برای دیدن محتوای تازه، صفحهٔ اینستاگرام " : "Follow "}
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-ink underline underline-offset-2 hover:text-brand-deep"
          >
            @{creator.instagramHandle}
          </a>{" "}
          {isFa ? ` را دنبال کنید${followers ? ` (${followers} دنبال‌کننده)` : ""}.` : ` on Instagram${followers ? ` (${followers})` : ""} for updates.`}
        </p>
        <a
          href={instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-[48px] items-center justify-center gap-2 rounded-base border-2 border-border bg-ink px-6 font-mono text-xs font-bold tracking-widest text-cream shadow-hard-sm transition-colors hover:bg-ink-soft"
        >
          <Instagram className="h-4 w-4" aria-hidden /> {isFa ? "دیدن صفحهٔ اینستاگرام" : "View Instagram profile"}
        </a>
      </div>
    </section>
  );
}
