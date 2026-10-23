"use client";

/**
 * /404 — app/not-found.tsx body (R2 Batch D: the legacy catch-all is gone).
 * Construction screen + CRUMB: retro, honest, one key back home.
 */

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dices } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";

export function ConstructionScreen() {
  const { getRandomVariation } = useContent();
  const { t } = useLanguage();
  const c = UI.construction as Record<string, string>;
  const home = UI.home as Record<string, string>;
  const pathname = usePathname();
  const router = useRouter();

  /* even lost pages get the dice — CRUMB throws you somewhere real */
  function onRandom() {
    const pick = getRandomVariation();
    if (!pick) return; // empty snapshot — nothing to jump to yet
    router.push(`/recipes/${pick.recipeSlug}/${pick.variationSlug}`);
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
      <p className="surface-raised px-3 py-2 font-mono text-xs" dir="ltr">
        <span className="text-ink-soft">{t(c, "route").toUpperCase()}:</span> {pathname}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <RetroButton asChild tone="primary">
          <Link href="/">{t(c, "back")}</Link>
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
