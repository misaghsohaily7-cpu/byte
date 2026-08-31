"use client";

/**
 * Catch-all for routes that arrive in later build steps — doubles as the
 * future empty-state: CRUMB ate the page. Retro, honest, one key back home.
 */

import { Link, useLocation, useNavigate } from "react-router-dom";
import { Dices } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getRandomVariation } from "@/data";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";
import { usePageMeta } from "@/hooks/use-page-meta";

export function ConstructionScreen() {
  const { t } = useLanguage();
  const c = UI.construction as Record<string, string>;
  const home = UI.home as Record<string, string>;
  const location = useLocation();
  const navigate = useNavigate();

  // 404 pages deserve honest titles too
  usePageMeta({
    titleFa: "صفحه پیدا نشد",
    titleEn: "Page not found",
    descriptionFa: c.text_fa,
    descriptionEn: c.text_en,
  });

  /* even lost pages get the dice — CRUMB throws you somewhere real */
  function onRandom() {
    const { recipeSlug, variationSlug } = getRandomVariation();
    navigate(`/recipes/${recipeSlug}/${variationSlug}`);
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center gap-6 px-4 py-20 text-center sm:px-6">
      <PixelCrumb size={140} />
      <span
        aria-hidden
        className="border-2 border-ink bg-ink px-2 py-1 font-pixel text-[9px] leading-none text-mustard"
      >
        {c.badge}
      </span>
      <h1 className="font-display text-3xl font-bold sm:text-5xl">{t(c, "title")}</h1>
      <p className="max-w-[55ch] leading-7 text-ink-soft">{t(c, "text")}</p>
      <p className="border-2 border-ink bg-surface px-3 py-2 font-mono text-xs shadow-hard" dir="ltr">
        <span className="text-ink-soft">{t(c, "route").toUpperCase()}:</span> {location.pathname}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <RetroButton asChild tone="primary">
          <Link to="/">{t(c, "back")}</Link>
        </RetroButton>
        <RetroButton
          tone="ghost"
          onClick={onRandom}
          aria-label={t(home, "random_aria")}
          title={t(home, "random_aria")}
          className="group font-mono text-sm"
        >
          <Dices
            className="h-4 w-4 transition-transform duration-300 group-hover:rotate-180"
            aria-hidden
          />
          <span dir="ltr">{t(home, "random")}</span>
        </RetroButton>
      </div>
    </main>
  );
}
