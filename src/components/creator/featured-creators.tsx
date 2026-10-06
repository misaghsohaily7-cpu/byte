import Link from "next/link";

import { formatFollowers } from "@/lib/creator-format";
import { getFeaturedCreators } from "@/lib/repositories/creators";

/**
 * FeaturedCreators (I8) — the homepage spotlight of PLATINUM creators (an
 * I8 Platinum benefit). Server component; renders nothing when there are no
 * platinum creators (graceful).
 */
export async function FeaturedCreators() {
  const creators = await getFeaturedCreators(6);
  if (creators.length === 0) return null;

  return (
    <section aria-label="Featured creators" className="border-t-2 border-ink bg-cream">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
          {"// FEATURED.CREATORS"}
        </p>
        <h2 className="mt-1 font-display text-2xl font-bold">💎 Platinum creators</h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {creators.map((c) => (
            <li key={c.id}>
              <Link
                href={`/creators/${c.instagramHandle}`}
                className="flex flex-col items-center gap-2 border-2 border-ink bg-surface p-3 text-center shadow-hard-sm card-hover hover-lift"
              >
                {c.avatar ? (
                  <img
                    src={c.avatar}
                    alt=""
                    width={56}
                    height={56}
                    className="h-14 w-14 rounded-full border-2 border-ink object-cover"
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-ink bg-surface-dim font-mono text-lg font-bold">
                    {(c.name ?? "?").slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span className="min-w-0 truncate text-sm font-semibold">
                  {c.name ?? `@${c.instagramHandle}`}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                  💎{c.instagramFollowers != null ? ` ${formatFollowers(c.instagramFollowers)}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
