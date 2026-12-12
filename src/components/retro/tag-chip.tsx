"use client";

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { cn } from "@/lib/utils";

interface TagChipProps {
  /** tag slug from the PostgreSQL tag registry */
  slug: string;
  className?: string;
}

/**
 * BYTE tag chip — mono style, 2px ink border (CHANGE 1 spec).
 * Shows the registry's localized name; EN = mono uppercase wide tracking,
 * FA = body font without tracking (letter-spacing breaks Persian joining).
 */
export function TagChip({ slug, className }: TagChipProps) {
  const { getTagBySlug } = useContent();
  const { t, isFa } = useLanguage();
  const tagsUi = UI.tags as Record<string, string>;
  const tag = getTagBySlug(slug);
  const label = tag ? (isFa ? tag.name_fa : tag.name_en) : slug;

  const cls = cn(
    "inline-flex max-w-full min-h-6 items-center rounded-base border border-[var(--vertical-primary)]/40 bg-[var(--vertical-muted)] px-2 py-0.5 text-ink leading-snug transition-colors duration-[var(--dur-key)] hover:border-border hover:bg-mustard hover:text-ink-on-accent",
    isFa ? "text-[11px] font-medium" : "font-mono text-[10px] uppercase tracking-widest",
    "tag-chip-link border-s-[3px] border-s-[var(--vertical-primary)] tap-48 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2", /* R6 STEP C: invisible hit-area → 48px touch target */
    className,
  );

  // A tag without a registry row cannot produce a working destination, so do
  // not render a decorative, non-clickable hashtag for stale content.
  if (!tag) return null;

  return (
    <Link
      href={`/tags/${encodeURIComponent(slug)}`}
      aria-label={`${t(tagsUi, "view_tag")} #${label}`}
      className={cls}
      dir="auto"
    >
      #{label}
    </Link>
  );
}
