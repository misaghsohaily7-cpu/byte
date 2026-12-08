"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import type { AnnouncementTone, SiteConfig } from "@/lib/site-config";
import { cn } from "@/lib/utils";

const TONE_CLASSES: Record<AnnouncementTone, string> = {
  mustard: "bg-mustard text-ink-on-accent",
  brand: "bg-brand-deep text-surface",
  ink: "bg-ink text-cream",
  leaf: "bg-leaf text-ink",
};

export function TopAnnouncement({
  announcement,
}: {
  announcement?: SiteConfig["announcement"] | null;
}) {
  const { isFa } = useLanguage();
  if (!announcement?.enabled) return null;

  const text = (isFa ? announcement.textFa : announcement.textEn || announcement.textFa)?.trim();
  if (!text) return null;

  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const href = announcement.href?.trim();
  const content = (
    <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-2 break-words [overflow-wrap:anywhere] font-body text-xs font-bold leading-snug sm:text-sm">
      <span>{text}</span>
      {href && <Arrow className="size-3.5 shrink-0" aria-hidden />}
    </span>
  );

  return (
    <div
      data-top-announcement=""
      className={cn(
        "max-w-full overflow-x-clip border-b-2 border-border px-3 py-2 text-center sm:px-4",
        TONE_CLASSES[announcement.tone] ?? TONE_CLASSES.mustard,
      )}
    >
      {href ? (
        href.startsWith("https://") ? (
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {content}
          </a>
        ) : (
          <Link
            href={href}
            className="inline-block underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {content}
          </Link>
        )
      ) : (
        content
      )}
    </div>
  );
}
