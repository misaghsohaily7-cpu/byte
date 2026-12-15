"use client";

import { ListVideo } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { SectionActionLink } from "@/components/retro/action-link";
import { PlaylistCard } from "@/components/retro/byte-card";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";

/** Small entry point to collections explicitly assigned to a site placement. */
export function PlaylistShelf({
  slot = "home",
  verticalId,
  playlists = [],
}: {
  slot?: "home" | "vertical" | "recipes" | "log" | "shop";
  verticalId?: string;
  playlists?: PublicPlaylistSummary[];
}) {
  const { isFa } = useLanguage();
  if (playlists.length === 0) return null;

  const kindLabel = isFa ? "مجموعه‌های موضوعی" : "Thematic collections";

  return (
    <section aria-labelledby={`playlist-shelf-${slot}-${verticalId ?? ""}`} className="bg-cream">
      <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-7 sm:px-6 md:py-10">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-[var(--vertical-primary)]">
              <ListVideo className="size-4" aria-hidden /> BYTE · CURATED
            </p>
            <h2
              id={`playlist-shelf-${slot}-${verticalId ?? ""}`}
              className="mt-1 flex items-center gap-2.5 font-display text-2xl font-bold"
            >
              <span aria-hidden className="inline-block h-6 w-1.5 shrink-0 rounded-full bg-brand" />
              {kindLabel}
            </h2>
          </div>
          <SectionActionLink
            href="/playlists"
            label={isFa ? "همهٔ مجموعه‌ها" : "All playlists"}
            isFa={isFa}
          />
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.slice(0, 3).map((playlist) => (
            <PlaylistCard key={playlist.id} playlist={playlist} isFa={isFa} />
          ))}
        </div>
      </div>
    </section>
  );
}
