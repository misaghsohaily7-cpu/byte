"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo, Package } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { Badge } from "@/components/ui/badge";
import { toPersianDigits } from "@/lib/design/numbers";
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

  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const heading =
    variant === "recipe"
      ? isFa ? "این دستور در این پلی‌لیست‌ها آمده است" : "Featured in These Playlists"
      : variant === "article"
        ? isFa ? "این مقاله در این پلی‌لیست‌ها آمده است" : "Included in These Playlists"
        : variant === "tool"
          ? isFa ? "پلی‌لیست‌های مرتبط با این ابزار" : "Playlists Using This Tool"
          : isFa ? "پلی‌لیست‌های پیشنهادی دیگر" : "More Curated Playlists";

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
              BYTE · PLAYLISTS
            </p>
            <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">{heading}</h2>
          </div>
          <Link
            href="/playlists"
            className="inline-flex min-h-9 items-center gap-1.5 font-body text-xs font-bold text-ink-soft transition-colors hover:text-brand-deep"
          >
            {isFa ? "همه پلی‌لیست‌ها" : "All playlists"}
            <Arrow className="size-3.5" aria-hidden />
          </Link>
        </div>

        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.map((pl) => {
            const title = isFa ? pl.titleFa : pl.titleEn || pl.titleFa;
            const desc = isFa ? pl.descriptionFa : pl.descriptionEn || pl.descriptionFa;
            const totalItems = pl.recipeCount + pl.articleCount + pl.productCount;
            return (
              <Link
                key={pl.id}
                href={`/playlists/${pl.slug}`}
                className="group flex flex-col overflow-hidden rounded-base border-2 border-border bg-surface shadow-hard-sm transition-all hover:-translate-y-0.5 hover:bg-cream"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden border-b-2 border-border bg-surface-dim">
                  {pl.coverImage ? (
                    <img
                      src={pl.coverImage}
                      alt={title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-mustard/20 text-brand-deep">
                      <ListVideo className="size-10" aria-hidden />
                    </div>
                  )}
                  <Badge variant="mustard" size="xs" className="absolute start-3 top-3 gap-1 shadow-hard-sm">
                    <ListVideo className="size-3" aria-hidden />
                    {isFa
                      ? `${toPersianDigits(String(totalItems))} مورد`
                      : `${totalItems} items`}
                  </Badge>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <h3 className="line-clamp-2 font-display text-base font-bold text-ink group-hover:text-brand-deep">
                    {title}
                  </h3>
                  {desc && (
                    <p className="mt-1.5 line-clamp-2 text-xs leading-6 text-ink-soft">
                      {desc}
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center gap-3 pt-4 text-[11px] font-bold text-ink-soft">
                    {pl.recipeCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <ChefHat className="size-3.5 text-brand-deep" aria-hidden />
                        {isFa ? toPersianDigits(String(pl.recipeCount)) : pl.recipeCount} {isFa ? "دستور" : "recipes"}
                      </span>
                    )}
                    {pl.articleCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <BookOpenText className="size-3.5 text-brand-deep" aria-hidden />
                        {isFa ? toPersianDigits(String(pl.articleCount)) : pl.articleCount} {isFa ? "مقاله" : "notes"}
                      </span>
                    )}
                    {pl.productCount > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Package className="size-3.5 text-brand-deep" aria-hidden />
                        {isFa ? toPersianDigits(String(pl.productCount)) : pl.productCount} {isFa ? "محصول" : "shop"}
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
