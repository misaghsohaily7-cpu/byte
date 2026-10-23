"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, ChefHat, ListVideo } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { ArticleCard } from "@/components/retro/article-card";
import { RecipeCard } from "@/components/retro/recipe-card";
import { Surface } from "@/components/ui/surface";
import { useLanguage } from "@/context/language-context";
import { useContent } from "@/data/client";
import type { ContentPlaylistEntry } from "@/data/types";

export function PlaylistsScreen({ slug }: { slug?: string }) {
  const { getArticleBySlug, getPlaylistBySlug, getPlaylists, getRecipeBySlug } = useContent();
  const { isFa } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const playlists = getPlaylists();

  if (slug) {
    const playlist = getPlaylistBySlug(slug);
    if (!playlist) {
      return (
        <div className="flex flex-1 flex-col">
          <Breadcrumbs items={[{ label: isFa ? "مجموعه‌ها" : "Playlists", to: "/playlists" }, { label: slug }]} />
          <section className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-4 py-20 text-center sm:px-6">
            <ListVideo className="size-10 text-ink-soft" aria-hidden />
            <h1 className="mt-4 font-display text-2xl font-bold">{isFa ? "این مجموعه در دسترس نیست" : "Playlist unavailable"}</h1>
            <Link href="/playlists" className="mt-5 inline-flex min-h-11 items-center gap-2 border-2 border-ink bg-mustard px-4 font-mono text-xs font-bold uppercase text-ink-on-accent shadow-hard-sm hover:bg-amber focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
              {isFa ? "دیدن مجموعه‌ها" : "Browse playlists"}<Arrow className="size-4" aria-hidden />
            </Link>
          </section>
        </div>
      );
    }

    const entries = playlist.items.flatMap((entry) => {
      const content = entry.kind === "recipe"
        ? getRecipeBySlug(entry.slug)
        : getArticleBySlug(entry.slug);
      return content ? [{ entry, content }] : [];
    });
    const title = isFa ? playlist.title_fa : playlist.title_en;
    const description = isFa ? playlist.description_fa : playlist.description_en;

    return (
      <div className="flex flex-1 flex-col">
        <Breadcrumbs items={[{ label: isFa ? "مجموعه‌ها" : "Playlists", to: "/playlists" }, { label: title }]} />
        <header className="border-b-2 border-ink bg-cream">
          <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-10 sm:px-6 md:py-14">
            <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep"><ListVideo className="size-4" aria-hidden /> BYTE · PLAYLIST</p>
            <h1 className="mt-3 max-w-4xl font-display text-3xl font-bold leading-tight sm:text-5xl">{title}</h1>
            {description && <p className="mt-4 max-w-[70ch] text-base leading-8 text-ink-soft sm:text-lg">{description}</p>}
            <p className="mt-5 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
              <span dir="ltr">{String(entries.length).padStart(2, "0")}</span>{" "}{isFa ? "مطلب در این مسیر" : "ordered items in this path"}
            </p>
          </div>
        </header>

        <section className="flex-1 bg-cream" aria-label={isFa ? "محتوای مجموعه" : "Playlist contents"}>
          <ol className="mx-auto grid w-full max-w-6xl 2xl:max-w-[1280px] grid-cols-1 gap-7 px-4 py-8 sm:px-6 md:grid-cols-2 md:py-10 lg:grid-cols-3">
            {entries.map(({ entry, content }, index) => (
              <li key={entry.id} className="min-w-0">
                <div className="mb-2 flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                  <span className="inline-flex size-7 items-center justify-center border-2 border-ink bg-mustard text-ink-on-accent" dir="ltr">{String(index + 1).padStart(2, "0")}</span>
                  {entry.kind === "recipe"
                    ? <><ChefHat className="size-4 text-leaf-deep" aria-hidden />{isFa ? "دستور" : "Recipe"}</>
                    : <><BookOpenText className="size-4 text-brand-deep" aria-hidden />{isFa ? "مقاله" : "Article"}</>}
                </div>
                {entry.kind === "recipe"
                  ? <RecipeCard recipe={content as NonNullable<ReturnType<typeof getRecipeBySlug>>} />
                  : <ArticleCard article={content as NonNullable<ReturnType<typeof getArticleBySlug>>} />}
              </li>
            ))}
          </ol>
        </section>
      </div>
    );
  }

  const title = isFa ? "مجموعه‌های BYTE" : "BYTE Playlists";
  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: title }]} />
      <header className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-10 sm:px-6 md:py-14">
          <p className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep"><ListVideo className="size-4" aria-hidden /> BYTE · CURATED PATHS</p>
          <h1 className="mt-3 font-display text-4xl font-bold sm:text-5xl">{title}</h1>
          <p className="mt-4 max-w-[70ch] text-base leading-8 text-ink-soft sm:text-lg">
            {isFa ? "دستورها و مقاله‌های مرتبط را در مسیرهایی مرتب دنبال کنید." : "Follow thoughtfully ordered paths through related recipes and articles."}
          </p>
        </div>
      </header>
      <section className="flex-1 bg-cream">
        <div className="mx-auto w-full max-w-6xl 2xl:max-w-[1280px] px-4 py-8 sm:px-6 md:py-10">
          {playlists.length ? (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {playlists.map((playlist) => {
                const recipeCount = playlist.items.filter((item) => item.kind === "recipe").length;
                const articleCount = playlist.items.filter((item) => item.kind === "article").length;
                return (
                  <li key={playlist.id}>
                    <Link href={`/playlists/${playlist.slug}`} className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand">
                      <Surface variant="raised" interactive className="flex h-full min-h-48 flex-col p-5">
                        <div className="flex items-center justify-between gap-3">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">BYTE · PATH</span>
                          <Arrow className="size-5 text-brand-deep transition-transform group-hover:-translate-x-1 rtl:group-hover:translate-x-1" aria-hidden />
                        </div>
                        <h2 className="mt-5 font-display text-2xl font-bold leading-snug group-hover:text-brand-deep">{isFa ? playlist.title_fa : playlist.title_en}</h2>
                        {(isFa ? playlist.description_fa : playlist.description_en) && <p className="mt-2 line-clamp-3 flex-1 leading-7 text-ink-soft">{isFa ? playlist.description_fa : playlist.description_en}</p>}
                        <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 border-t-2 border-line pt-3 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                          {recipeCount > 0 && <span className="inline-flex items-center gap-1.5"><ChefHat className="size-4 text-leaf-deep" aria-hidden />{recipeCount} {isFa ? "دستور" : "recipes"}</span>}
                          {articleCount > 0 && <span className="inline-flex items-center gap-1.5"><BookOpenText className="size-4 text-brand-deep" aria-hidden />{articleCount} {isFa ? "مقاله" : "articles"}</span>}
                        </div>
                      </Surface>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Surface variant="dashed" className="flex min-h-64 flex-col items-center justify-center p-8 text-center">
              <ListVideo className="size-9 text-ink-soft" aria-hidden />
              <h2 className="mt-4 font-display text-xl font-bold">{isFa ? "هنوز مجموعه‌ای منتشر نشده" : "No playlists published yet"}</h2>
              <p className="mt-2 max-w-[50ch] leading-7 text-ink-soft">{isFa ? "وقتی مجموعه‌ای از مقاله‌ها و دستورها آماده شود، از همین‌جا می‌توانید مسیرش را دنبال کنید." : "Curated paths will appear here once they are ready to follow."}</p>
            </Surface>
          )}
        </div>
      </section>
    </div>
  );
}
