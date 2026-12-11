import Link from "next/link";
import { Gem } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Surface } from "@/components/ui/surface";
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
    <section aria-label="Featured creators" className="border-t-2 border-border bg-cream">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
        <h2 className="mt-1 flex items-center gap-2 font-display text-2xl font-bold">
          <Gem className="size-6 shrink-0 text-brand-deep" aria-hidden />
          Platinum creators
        </h2>
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {creators.map((c) => (
            <li key={c.id}>
              <Surface variant="raised-sm" interactive className="h-full card-hover">
                <Link
                  href={`/creators/${c.instagramHandle}`}
                  className="flex h-full flex-col items-center gap-2 p-3 text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Avatar className="size-14">
                    {c.avatar ? <AvatarImage src={c.avatar} alt="" /> : null}
                    <AvatarFallback className="font-mono text-lg font-bold">
                      {(c.name ?? "?").slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0 truncate text-sm font-semibold">
                    {c.name ?? `@${c.instagramHandle}`}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                    <Gem className="size-3 text-brand-deep" aria-hidden />
                    {c.instagramFollowers != null ? formatFollowers(c.instagramFollowers) : "PLATINUM"}
                  </span>
                </Link>
              </Surface>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
