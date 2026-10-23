"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import { Surface } from "@/components/ui/surface";

/** Small entry point to curated, mixed recipe/article sequences. */
export function PlaylistShelf({ kind }: { kind: "recipe" | "article" }) {
  const { getPlaylists } = useContent();
  const { isFa } = useLanguage();
  const playlists = getPlaylists().filter((playlist) =>
    playlist.items.some((item) => item.kind === kind),
  );
  if (playlists.length === 0) return null;

  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const kindLabel = kind === "recipe"
    ? (isFa ? "مسیر دستورها" : "Recipe paths")
    : (isFa ? "مسیر مقاله‌ها" : "Reading paths");

  return (
    <section aria-labelledby={`playlist-shelf-${kind}`} className="border-b-2 border-ink bg-surface-dim">
      <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-6 sm:px-6 md:py-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--vertical-primary)]">
              <ListVideo className="size-4" aria-hidden /> BYTE · CURATED
            </p>
            <h2 id={`playlist-shelf-${kind}`} className="mt-1 font-display text-2xl font-bold">
              {kindLabel}
            </h2>
          </div>
          <Link href="/playlists" className="inline-flex min-h-10 items-center gap-2 border-b-2 border-ink px-1 font-mono text-[10px] font-bold uppercase tracking-wider text-ink hover:text-brand-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
            {isFa ? "همهٔ مجموعه‌ها" : "All playlists"}
            <Arrow className="size-4" aria-hidden />
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.slice(0, 3).map((playlist) => {
            const recipeCount = playlist.items.filter((item) => item.kind === "recipe").length;
            const articleCount = playlist.items.filter((item) => item.kind === "article").length;
            return (
              <Link key={playlist.id} href={`/playlists/${playlist.slug}`} className="group rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                <Surface variant="raised-sm" interactive className="flex h-full min-h-28 flex-col justify-between p-4">
                  <div>
                    <h3 className="font-display text-lg font-bold leading-snug group-hover:text-brand-deep">
                      {isFa ? playlist.title_fa : playlist.title_en}
                    </h3>
                    {(isFa ? playlist.description_fa : playlist.description_en) && (
                      <p className="mt-1 line-clamp-2 text-sm leading-6 text-ink-soft">
                        {isFa ? playlist.description_fa : playlist.description_en}
                      </p>
                    )}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {recipeCount > 0 && <span className="inline-flex items-center gap-1"><ChefHat className="size-3.5" aria-hidden />{recipeCount} {isFa ? "دستور" : "recipes"}</span>}
                      {articleCount > 0 && <span className="inline-flex items-center gap-1"><BookOpenText className="size-3.5" aria-hidden />{articleCount} {isFa ? "مقاله" : "articles"}</span>}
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
