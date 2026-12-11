"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo, Package } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { Surface } from "@/components/ui/surface";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";

/** Small entry point to collections explicitly assigned to a site placement. */
export function PlaylistShelf({ slot = "home", verticalId, playlists = [] }: { slot?: "home" | "vertical" | "recipes" | "log" | "shop"; verticalId?: string; playlists?: PublicPlaylistSummary[] }) {
  const { isFa } = useLanguage();
  if (playlists.length === 0) return null;

  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const kindLabel = isFa ? "مجموعه‌های موضوعی" : "Thematic collections";

  return (
    <section aria-labelledby={`playlist-shelf-${slot}-${verticalId ?? ""}`} className="border-b-2 border-border bg-surface-dim">
      <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-6 sm:px-6 md:py-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--vertical-primary)]">
              <ListVideo className="size-4" aria-hidden /> BYTE · CURATED
            </p>
              <h2 id={`playlist-shelf-${slot}-${verticalId ?? ""}`} className="mt-1 font-display text-2xl font-bold">
              {kindLabel}
            </h2>
          </div>
          <Link href="/playlists" className="inline-flex min-h-10 items-center gap-2 border-b-2 border-border px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-ink hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
            {isFa ? "همهٔ مجموعه‌ها" : "All playlists"}
            <Arrow className="size-4" aria-hidden />
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.slice(0, 3).map((playlist) => {
            const recipeCount = playlist.recipeCount;
            const articleCount = playlist.articleCount;
            const productCount = playlist.productCount;
            return (
              <Link key={playlist.id} href={`/playlists/${playlist.slug}`} className="group rounded-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                <Surface variant="raised-sm" interactive className="flex h-full min-h-28 flex-col justify-between p-4">
                  <div>
                    <h3 className="font-display text-lg font-bold leading-snug group-hover:text-brand-deep">
                      {isFa ? playlist.titleFa : playlist.titleEn}
                    </h3>
                    {(isFa ? playlist.descriptionFa : playlist.descriptionEn) && (
                      <p className="mt-1 line-clamp-2 text-sm leading-6 text-ink-soft">
                        {isFa ? playlist.descriptionFa : playlist.descriptionEn}
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {recipeCount > 0 && <span className="inline-flex items-center gap-1"><ChefHat className="size-3.5" aria-hidden />{recipeCount} {isFa ? "دستور" : "recipes"}</span>}
                      {articleCount > 0 && <span className="inline-flex items-center gap-1"><BookOpenText className="size-3.5" aria-hidden />{articleCount} {isFa ? "مقاله" : "articles"}</span>}
                      {productCount > 0 && <span className="inline-flex items-center gap-1"><Package className="size-3.5" aria-hidden />{productCount} {isFa ? "محصول" : "products"}</span>}
                    </span>
                    <Arrow className="size-4 shrink-0 text-brand-deep transition-transform group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" aria-hidden />
                  </div>
                </Surface>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
