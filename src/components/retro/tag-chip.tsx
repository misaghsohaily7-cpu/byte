"use client";

import Link from "next/link";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { cn } from "@/lib/utils";

interface TagChipProps {
  /** tag slug from the PostgreSQL tag registry */
  slug: string;
  /**
 * true  → <Link> to the registry-backed /tags/:slug page
 * false → decorative <span> (for legacy cards that still wrap their content)
   */
  interactive?: boolean;
  className?: string;
}

/**
 * BYTE tag chip — mono style, 2px ink border (CHANGE 1 spec).
 * Shows the registry's localized name; EN = mono uppercase wide tracking,
 * FA = body font without tracking (letter-spacing breaks Persian joining).
 */
export function TagChip({ slug, interactive = true, className }: TagChipProps) {
  const { getTagBySlug } = useContent();
  const { t, isFa } = useLanguage();
  const tagsUi = UI.tags as Record<string, string>;
  const tag = getTagBySlug(slug);
  const label = tag ? (isFa ? tag.name_fa : tag.name_en) : slug;

  const cls = cn(
    "inline-flex max-w-full items-center border-2 border-ink bg-surface px-1.5 py-0.5 text-ink transition-colors duration-[var(--dur-key)]",
    isFa ? "text-[11px] leading-5" : "font-mono text-[10px] uppercase tracking-widest",
    interactive
      ? "tag-chip-link border-s-4 border-s-[var(--vertical-primary)] tap-48 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-primary)] focus-visible:ring-offset-2" /* R6 STEP C: invisible hit-area → 48px touch target */
      : "border-line text-ink-soft group-hover:border-ink group-hover:text-ink",
    className,
  );

  // Legacy slugs can survive in older content projections. Keep their label
  // visible, but never send users to a registry route that will 404.
  if (!interactive || !tag) return <span className={cls} dir="auto">#{label}</span>;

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
