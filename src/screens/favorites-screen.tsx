"use client";

/**
 * /favorites — FAV.DAT.
 * Recipe shelf from the typed favorites store (C5-2 v2: recipes/products/
 * articles — this screen is the RECIPES slice). Handles stale slugs
 * gracefully, CLEAR ALL with toast feedback, CRUMB empty state + browse CTA.
 * Signed-in users: clears/imports mirror to the account automatically.
 */

import { useRef, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import { Download, Heart, Trash2, Upload } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { useFavorites } from "@/context/favorites-context";
import { UI, getRecipeBySlug, type RecipeFamily } from "@/data";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { RecipeCard } from "@/components/retro/recipe-card";
import { usePageMeta } from "@/hooks/use-page-meta";
import { useToast } from "@/hooks/use-toast";

export function FavoritesScreen() {
  const { t, isFa } = useLanguage();
  const ui = UI.favorites as Record<string, string>;
  const recipesUi = UI.recipes as Record<string, string>;
  const { favorites, count, clearAll, importFavorites } = useFavorites();
  const shelf = favorites.recipes;
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  usePageMeta({
    titleFa: "علاقه‌مندی‌ها",
    titleEn: "FAVORITES",
    descriptionFa: t(ui, "sub"),
    descriptionEn: t(ui, "sub"),
  });

  /* drop slugs that no longer exist in the content (deleted/renamed recipes) */
  const saved = shelf
    .map((slug) => getRecipeBySlug(slug))
    .filter((r): r is RecipeFamily => Boolean(r));

  function onClearAll() {
    clearAll();
    toast({ description: isFa ? ui.cleared_fa : ui.cleared_en });
  }

  /* EXPORT — FAV.DAT as a real .json file the user owns */
  function onExport() {
    const payload = JSON.stringify(
      {
        app: "byte.favs",
        version: 1,
        exportedAt: new Date().toISOString(),
        favorites: shelf,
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
        /* accepts v2 files ({favorites:{recipes,…}}), v1 files ({favorites:[slugs]})
           and bare arrays — v2 recipe slugs import directly, everything else
           lands on the recipe shelf as well */
        const parsedBody = (parsed as { favorites?: unknown })?.favorites ?? parsed;
        const slugs = Array.isArray(parsedBody)
          ? parsedBody.filter(asString)
          : Array.isArray((parsedBody as { recipes?: unknown })?.recipes)
            ? (parsedBody as { recipes: unknown[] }).recipes.filter(asString)
            : [];
        const added = importFavorites(slugs);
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
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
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
        {/* hidden file input — the IMPORT keys below just trigger it */}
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
          {saved.length > 0 ? (
            <>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-xs font-bold uppercase tracking-widest text-ink-soft">
                  <span dir="ltr" className="text-brand-deep">
                    {String(saved.length).padStart(2, "0")}
                  </span>{" "}
                  {isFa ? ui.count_fa : ui.count_en}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <RetroButton
                    tone="ghost"
                    onClick={() => fileRef.current?.click()}
                    aria-label={isFa ? ui.import_aria_fa : ui.import_aria_en}
                    className="no-print h-9 px-3 font-mono text-[11px]"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden />
                    {isFa ? ui.import_fa : ui.import_en}
                  </RetroButton>
                  <RetroButton
                    tone="ghost"
                    onClick={onExport}
                    aria-label={isFa ? ui.export_aria_fa : ui.export_aria_en}
                    className="no-print h-9 px-3 font-mono text-[11px]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden />
                    {isFa ? ui.export_fa : ui.export_en}
                  </RetroButton>
                  <RetroButton
                    tone="ghost"
                    onClick={onClearAll}
                    className="no-print h-9 px-3 font-mono text-[11px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden />
                    {isFa ? ui.clear_fa : ui.clear_en}
                  </RetroButton>
                </div>
              </div>

              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {saved.map((recipe) => (
                  <RecipeCard key={recipe.slug} recipe={recipe} />
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center border-2 border-dashed border-line bg-surface px-6 py-14 text-center">
              <PixelCrumb size={110} />
              <p className="mt-6 max-w-[45ch] font-display text-xl font-bold leading-relaxed">
                {isFa ? ui.empty_fa : ui.empty_en}
              </p>
              <p className="mt-2 flex items-center gap-2 font-pixel text-[9px] tracking-widest text-ink-soft">
                <Heart className="h-3 w-3" aria-hidden />
                {ui.err_badge}
              </p>
              <RetroButton asChild tone="primary" className="mt-6 font-mono text-xs">
                <Link to="/recipes">{isFa ? ui.browse_fa : ui.browse_en}</Link>
              </RetroButton>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label={isFa ? ui.import_aria_fa : ui.import_aria_en}
                className="no-print mt-4 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-soft underline decoration-dotted underline-offset-4 transition-colors hover:text-brand-deep"
              >
                <Upload className="h-3 w-3" aria-hidden />
                {isFa ? ui.import_fa : ui.import_en}
              </button>
            </div>
          )}

          {/* cross-link */}
          {saved.length > 0 && (
            <p className="mt-10 border-t-2 border-line pt-6 text-center font-mono text-[11px] uppercase tracking-widest text-ink-soft">
              {isFa ? "دنبال دستور تازه می‌گردید؟ " : "HUNTING FOR A NEW RECIPE? "}
              <Link
                to="/recipes"
                className="font-bold text-brand-deep hover:underline hover:underline-offset-4"
              >
                {isFa ? recipesUi.title_fa : recipesUi.title_en} →
              </Link>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
