"use client";

import { Link } from "react-router-dom";
import { useLanguage } from "@/context/language-context";
import { UI, getTagBySlug } from "@/data";
import { cn } from "@/lib/utils";

interface TagChipProps {
  /** tag slug from the tags.json registry */
  slug: string;
  /**
   * true  → <Link> to /tags/:slug (detail pages)
   * false → decorative <span> (cards wrap everything in one big <Link>;
   *         nested interactive content is invalid HTML, so card chips
   *         stay visual and inherit the card's own hover lift)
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
  const { t, isFa } = useLanguage();
  const tagsUi = UI.tags as Record<string, string>;
  const tag = getTagBySlug(slug);
  const label = tag ? (isFa ? tag.name_fa : tag.name_en) : slug;

  const cls = cn(
    "inline-flex max-w-full items-center border-2 border-ink bg-surface px-1.5 py-0.5 text-ink transition-colors",
    isFa ? "text-[11px] leading-5" : "font-mono text-[10px] uppercase tracking-widest",
    interactive
      ? "hover:bg-mustard"
      : "border-line text-ink-soft group-hover:border-ink group-hover:text-ink",
    className,
  );

  if (!interactive) {
    return (
      <span className={cls} dir="ltr">
        #{label}
      </span>
    );
  }

  return (
    <Link
      to={`/tags/${encodeURIComponent(slug)}`}
      aria-label={`${t(tagsUi, "view_tag")} #${label}`}
      className={cls}
      dir="ltr"
    >
      #{label}
    </Link>
  );
}
