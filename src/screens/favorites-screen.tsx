"use client";

/**
 * /favorites — FAV.DAT (R2: real server route — metadata lives in the page).
 * Recipe shelf from the typed favorites store (C5-2 v2: recipes/products/
 * articles — this screen is the RECIPES slice). Handles stale slugs
 * gracefully, CLEAR ALL with toast feedback, CRUMB empty state + browse CTA.
 * Signed-in users: clears/imports mirror to the account automatically.
 */

import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import Link from "next/link";
import { Download, Heart, Trash2, Upload } from "lucide-react";
import { useSession } from "next-auth/react";
import { useLanguage } from "@/context/language-context";
import { useFavorites, type FavType } from "@/context/favorites-context";
import { UI, type RecipeFamily, useContent } from "@/data/client";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { RecipeCard } from "@/components/retro/recipe-card";
import { ProductCard } from "@/components/retro/product-card";
import { ArticleCard } from "@/components/retro/article-card";
import { useToast } from "@/hooks/use-toast";

export function FavoritesScreen() {
  const { getRecipeBySlug, getProductBySlug, getArticleBySlug } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.favorites as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const { favorites, count, clearAll, importFavorites } = useFavorites();
  const { status } = useSession();
  const [type, setType] = useState<FavType | "all">("all");
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  /* Resolve every saved type so the page total agrees with the header badge. */
  const saved = {
    recipe: favorites.recipes.map(getRecipeBySlug).filter((item): item is RecipeFamily => Boolean(item)),
    product: favorites.products.map(getProductBySlug).filter((item): item is NonNullable<typeof item> => Boolean(item?.published)),
    article: favorites.articles.map(getArticleBySlug).filter((item): item is NonNullable<typeof item> => Boolean(item)),
  };
  const totalResolved = saved.recipe.length + saved.product.length + saved.article.length;
  const cards: Array<{ key: string; type: FavType; card: ReactNode }> = [
    ...saved.recipe.map((recipe) => ({ key: recipe.slug, type: "recipe" as const, card: <RecipeCard recipe={recipe} /> })),
    ...saved.product.map((product) => ({ key: product.slug, type: "product" as const, card: <ProductCard product={product} /> })),
    ...saved.article.map((article) => ({ key: article.slug, type: "article" as const, card: <ArticleCard article={article} /> })),
  ];
  const visibleCards = type === "all" ? cards : cards.filter((item) => item.type === type);
  const accountHref = status === "authenticated" ? "/me" : "/login?next=%2Ffavorites";

  function onClearAll() {
    clearAll();
    toast({ description: isFa ? ui.cleared_fa : ui.cleared_en });
  }

  /* EXPORT — FAV.DAT as a real .json file the user owns */
  function onExport() {
    const payload = JSON.stringify(
      {
        app: "byte.favs",
        version: 2,
        exportedAt: new Date().toISOString(),
        favorites,
      },
      null,
      2,
    );
    const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `byte-favs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast({ description: isFa ? ui.exported_fa : ui.exported_en });
  }

  /* IMPORT — accepts both the BYTE export shape ({favorites:[…]}) and a bare
     string array; merged (never replaced) with an honest "how many new" toast */
  function onImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result));
        const asString = (x: unknown): x is string => typeof x === "string";
        /* Previous exports used a recipe slug array; v2 preserves each type. */
        const parsedBody = (parsed as { favorites?: unknown })?.favorites ?? parsed;
        const body = typeof parsedBody === "object" && parsedBody !== null
          ? parsedBody as { recipes?: unknown; products?: unknown; articles?: unknown }
          : null;
        const imported = Array.isArray(parsedBody)
          ? parsedBody.filter(asString)
          : {
              recipes: Array.isArray(body?.recipes) ? body.recipes.filter(asString) : [],
              products: Array.isArray(body?.products) ? body.products.filter(asString) : [],
              articles: Array.isArray(body?.articles) ? body.articles.filter(asString) : [],
            };
        const added = importFavorites(imported);
        const faMsg = added > 0 ? ui.imported_fa : ui.import_noop_fa;
        const enMsg = added > 0 ? ui.imported_en : ui.import_noop_en;
        toast({
          description: (isFa ? faMsg : enMsg).replace(
            "{n}",
            String(added).padStart(2, "0"),
          ),
        });
      } catch {
        toast({ description: isFa ? ui.import_bad_fa : ui.import_bad_en });
      }
    };
    reader.onerror = () => toast({ description: isFa ? ui.import_bad_fa : ui.import_bad_en });
    reader.readAsText(file);
  }

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: isFa ? ui.label_fa : ui.label_en }]} />

      {/* ---------------- page header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.kicker}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-4xl font-bold sm:text-5xl">
              {isFa ? ui.label_fa : ui.label_en}
            </h1>
            <span
              aria-hidden
              className={count > 0 ? "h-3 w-3 animate-blink bg-brand" : "h-3 w-3 bg-line"}
            />
          </div>
          <p className="mt-4 max-w-[65ch] text-start leading-7 text-ink-soft">{t(ui, "sub")}</p>
        </div>
      </section>

      {/* ---------------- shelf ---------------- */}
      <section className="bg-surface-dim">
        {/* Hidden file input — the clearly labeled restore action opens it. */}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          onChange={onImportFile}
          className="sr-only"
          aria-label={isFa ? ui.import_aria_fa : ui.import_aria_en}
          tabIndex={-1}
        />
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 md:py-10">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
              <span dir="ltr" className="text-brand-deep">
                {String(totalResolved).padStart(2, "0")}
              </span>{" "}
              {isFa ? ui.count_fa : ui.count_en}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <RetroButton asChild tone="ghost" className="no-print h-11 px-3 font-mono text-[11px]">
                <Link href={accountHref}>
                  {status === "authenticated"
                    ? (isFa ? ui.account_fa : ui.account_en)
                    : (isFa ? ui.login_fa : ui.login_en)}
                </Link>
              </RetroButton>
              <RetroButton
                tone="ghost"
                onClick={() => fileRef.current?.click()}
                aria-label={isFa ? ui.import_aria_fa : ui.import_aria_en}
                className="no-print h-11 px-3 font-mono text-[11px]"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden />
                {isFa ? ui.import_fa : ui.import_en}
              </RetroButton>
              {count > 0 && (
                <>
                  <RetroButton
                    tone="ghost"
                    onClick={onExport}
                    aria-label={isFa ? ui.export_aria_fa : ui.export_aria_en}
                    className="no-print h-11 px-3 font-mono text-[11px]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden />
                    {isFa ? ui.export_fa : ui.export_en}
                  </RetroButton>
                  <RetroButton
                    tone="ghost"
                    onClick={onClearAll}
                    className="no-print h-11 px-3 font-mono text-[11px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    {isFa ? ui.clear_fa : ui.clear_en}
                  </RetroButton>
                </>
              )}
            </div>
          </div>

          {count > totalResolved && (
            <p role="status" className="mb-5 border-s-4 border-mustard bg-surface px-4 py-3 text-sm text-ink-soft">
              {isFa ? ui.unavailable_fa : ui.unavailable_en}
            </p>
          )}

          {count > 0 && (
            <div role="group" aria-label={isFa ? ui.filter_aria_fa : ui.filter_aria_en} className="mb-6 flex flex-wrap gap-2">
              {([
                ["all", isFa ? ui.all_fa : ui.all_en, totalResolved],
                ["recipe", isFa ? ui.recipes_fa : ui.recipes_en, saved.recipe.length],
                ["article", isFa ? ui.articles_fa : ui.articles_en, saved.article.length],
                ["product", isFa ? ui.products_fa : ui.products_en, saved.product.length],
              ] as const).map(([key, label, itemCount]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={type === key}
                  onClick={() => setType(key)}
                  className={`min-h-10 border-2 border-ink px-3 font-mono text-[10px] font-bold uppercase tracking-wider shadow-hard-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${type === key ? "bg-mustard text-ink-on-accent" : "bg-surface text-ink hover:bg-surface-dim"}`}
                >
                  {label} <span dir="ltr" className="ms-1">{String(itemCount).padStart(2, "0")}</span>
                </button>
              ))}
            </div>
          )}

          {visibleCards.length > 0 ? (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {visibleCards.map(({ key, card }) => <div key={key}>{card}</div>)}
            </div>
          ) : (
            <div className="flex flex-col items-center border-2 border-dashed border-line bg-surface px-6 py-14 text-center">
              <PixelCrumb size={100} />
              <p className="mt-5 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {count === 0
                  ? (isFa ? ui.empty_fa : ui.empty_en)
                  : totalResolved === 0
                    ? (isFa ? ui.unavailable_empty_fa : ui.unavailable_empty_en)
                    : (isFa ? ui.empty_type_fa : ui.empty_type_en)}
              </p>
              {count > 0 && totalResolved > 0 && type !== "all" && (
                <button type="button" onClick={() => setType("all")} className="mt-4 min-h-10 font-mono text-xs font-bold text-brand-deep underline underline-offset-4">
                  {isFa ? ui.show_all_fa : ui.show_all_en}
                </button>
              )}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <RetroButton asChild tone="primary" className="font-mono text-xs">
                  <Link href={type === "article" ? "/log" : type === "product" ? "/shop" : "/recipes"}>
                    <Heart className="h-3.5 w-3.5" aria-hidden />
                    {type === "article" ? (isFa ? ui.browse_articles_fa : ui.browse_articles_en)
                      : type === "product" ? (isFa ? ui.browse_products_fa : ui.browse_products_en)
                        : (isFa ? ui.browse_fa : ui.browse_en)}
                  </Link>
                </RetroButton>
              </div>
            </div>
          )}

          {totalResolved > 0 && (
            <p className="mt-10 border-t-2 border-line pt-6 text-center font-mono text-[11px] uppercase tracking-widest text-ink-soft">
              {isFa ? "دنبال دستور تازه می‌گردید؟ " : "HUNTING FOR A NEW RECIPE? "}
              <Link href="/recipes" className="font-bold text-brand-deep hover:underline hover:underline-offset-4">
                {isFa ? recipesUi.title_fa : recipesUi.title_en} →
              </Link>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
