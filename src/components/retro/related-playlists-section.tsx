"use client";

import { useLanguage } from "@/context/language-context";
import { SectionActionLink } from "@/components/retro/action-link";
import { PlaylistCard } from "@/components/retro/byte-card";
import type { PublicPlaylistSummary } from "@/lib/repositories/playlists";
import { cn } from "@/lib/utils";

type Variant = "recipe" | "article" | "tool" | "playlist";

export function RelatedPlaylistsSection({
  playlists,
  variant = "recipe",
  surface = "cream",
}: {
  playlists: readonly PublicPlaylistSummary[];
  variant?: Variant;
  surface?: "cream" | "surface" | "surface-dim";
}) {
  const { isFa } = useLanguage();
  if (!playlists || playlists.length === 0) return null;

  const heading =
    variant === "recipe"
      ? isFa ? "این دستور در این مجموعه‌ها آمده است" : "Featured in These Playlists"
      : variant === "article"
        ? isFa ? "این مقاله در این مجموعه‌ها آمده است" : "Included in These Playlists"
        : variant === "tool"
          ? isFa ? "مجموعه‌های مرتبط با این ابزار" : "Playlists Using This Tool"
          : isFa ? "مجموعه‌های پیشنهادی دیگر" : "More Curated Playlists";

  const surfaceBg =
    surface === "surface"
      ? "bg-surface"
      : surface === "surface-dim"
        ? "bg-surface-dim"
        : "bg-cream";

  return (
    <section
      aria-label={heading}
      className={cn("border-t-2 border-border", surfaceBg)}
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-line pb-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">
              {isFa ? "مجموعه‌های بایت" : "BYTE · PLAYLISTS"}
            </p>
            <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">{heading}</h2>
          </div>
          <SectionActionLink
            href="/playlists"
            label={isFa ? "همه مجموعه‌ها" : "All playlists"}
            isFa={isFa}
          />
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.map((pl) => (
            <PlaylistCard key={pl.id} playlist={pl} isFa={isFa} />
          ))}
        </div>
      </div>
    </section>
  );
}
