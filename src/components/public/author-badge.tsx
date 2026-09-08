import Link from "next/link";
import type { PublicAuthor } from "@/data/types";

/**
 * AUTHOR.BAT (C1) — attribution badge under article/recipe titles.
 * Retro-terminal: 2px ink border, mono meta, pixel-art avatar frame.
 * Server component (no hooks) — renders identically in SSR and RSC.
 * Bilingual-safe: layout follows the page's dir; text flows inline.
 */
export function AuthorBadge({ author }: { author: PublicAuthor }) {
  return (
    <Link
      href={`/writers/${encodeURIComponent(author.slug)}`}
      className="group mt-4 inline-flex items-center gap-3 border-2 border-ink bg-surface px-3 py-2 shadow-hard-sm transition-colors hover:bg-surface-dim"
    >
      {author.avatar ? (
        <img
          src={author.avatar}
          alt={author.name}
          width={40}
          height={40}
          className="h-10 w-10 shrink-0 rounded-full border-2 border-ink object-cover"
        />
      ) : (
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-cream font-display text-lg font-bold text-ink"
        >
          {author.name.slice(0, 1).toUpperCase()}
        </span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="font-mono text-[9px] font-bold uppercase tracking-[0.25em] text-ink-soft">
          WRITTEN BY
        </span>
        <span className="truncate font-display text-sm font-bold text-ink group-hover:text-brand-deep">
          {author.name}
          {author.title ? <span className="ms-2 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">{author.title}</span> : null}
        </span>
      </span>
    </Link>
  );
}
