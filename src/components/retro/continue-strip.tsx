"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, BookOpenText, Calculator, ChefHat, History } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import {
  EMPTY_KITCHEN_ACTIVITY,
  KITCHEN_ACTIVITY_EVENT,
  loadKitchenActivity,
  type KitchenActivityState,
} from "@/lib/kitchen-activity";
import { CALCULATORS } from "@/lib/tools/calculator-registry";
import { Badge } from "@/components/ui/badge";
import { Surface } from "@/components/ui/surface";

type ResumeCard = {
  key: string;
  href: string;
  badgeFa: string;
  badgeEn: string;
  titleFa: string;
  titleEn: string;
  metaFa: string;
  metaEn: string;
  kind: "cook" | "tool" | "read";
};

export function ContinueStrip() {
  const { isFa } = useLanguage();
  const [activity, setActivity] = useState<KitchenActivityState>(EMPTY_KITCHEN_ACTIVITY);
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  useEffect(() => {
    const sync = () => setActivity(loadKitchenActivity());
    sync();
    window.addEventListener(KITCHEN_ACTIVITY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(KITCHEN_ACTIVITY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const cards: ResumeCard[] = [];

  const latestCook = activity.cookedRecipes[0];
  if (latestCook) {
    cards.push({
      key: `cook:${latestCook.id}`,
      href: `/recipes/${latestCook.recipeSlug}/${latestCook.variationSlug}/cook`,
      badgeFa: "پخت دوباره",
      badgeEn: "Cook again",
      titleFa: latestCook.titleFa,
      titleEn: latestCook.titleEn,
      metaFa: latestCook.variationFa,
      metaEn: latestCook.variationEn,
      kind: "cook",
    });
  }

  const latestTool = activity.recentTools[0];
  if (latestTool) {
    const toolDef = CALCULATORS.find((item) => item.slug === latestTool.slug && item.status === "live");
    if (toolDef) {
      cards.push({
        key: `tool:${toolDef.slug}`,
        href: `/tools/${toolDef.slug}`,
        badgeFa: "ابزار اخیر",
        badgeEn: "Recent tool",
        titleFa: toolDef.nameFa,
        titleEn: toolDef.nameEn,
        metaFa: "محاسبه‌گر",
        metaEn: "Calculator",
        kind: "tool",
      });
    }
  }

  for (const read of activity.recentReads) {
    if (cards.length >= 4) break;
    if (latestCook && read.kind === "recipe" && read.slug === latestCook.recipeSlug) continue;
    cards.push({
      key: `read:${read.kind}:${read.slug}`,
      href: read.kind === "recipe" ? `/recipes/${read.slug}` : `/log/${read.slug}`,
      badgeFa: "ادامه مطالعه",
      badgeEn: "Resume",
      titleFa: read.titleFa,
      titleEn: read.titleEn,
      metaFa: read.kind === "recipe" ? "دستور پخت" : "مقاله لاگ",
      metaEn: read.kind === "recipe" ? "Recipe" : "Log article",
      kind: "read",
    });
  }

  if (cards.length === 0) return null;

  return (
    <section
      aria-label={isFa ? "ادامه از جایی که بودی" : "Pick up where you left off"}
      className="border-b-2 border-border bg-surface-dim"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="size-4 text-brand-deep" aria-hidden />
            <h2 className="font-display text-base font-bold sm:text-lg">
              {isFa ? "ادامه از جایی که بودی" : "Pick up where you left off"}
            </h2>
          </div>
          <Link
            href="/me?tab=activity"
            className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase tracking-wider text-brand-deep hover:underline"
          >
            {isFa ? "دفترچه آشپزخانه" : "Kitchen log"}
            <Arrow className="size-3.5" aria-hidden />
          </Link>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.slice(0, 4).map((card) => {
            const Icon =
              card.kind === "cook" ? ChefHat : card.kind === "tool" ? Calculator : BookOpenText;
            return (
              <li key={card.key}>
                <Link
                  href={card.href}
                  className="group block h-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <Surface variant="raised-sm" interactive className="flex h-full flex-col justify-between bg-surface p-3.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="mustard" size="xs" className="font-body text-[10px] font-bold">
                          {isFa ? card.badgeFa : card.badgeEn}
                        </Badge>
                        <Icon className="size-4 text-brand-deep" aria-hidden />
                      </div>
                      <h3 className="mt-2.5 line-clamp-1 font-display text-sm font-bold leading-snug text-ink group-hover:text-brand-deep">
                        {isFa ? card.titleFa : card.titleEn}
                      </h3>
                    </div>
                    <p className="mt-1.5 flex items-center justify-between gap-2 text-xs text-ink-soft">
                      <span className="truncate">{isFa ? card.metaFa : card.metaEn}</span>
                      <Arrow className="size-3.5 shrink-0 text-brand-deep transition-transform group-hover:-translate-x-0.5 rtl:group-hover:translate-x-0.5" aria-hidden />
                    </p>
                  </Surface>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
