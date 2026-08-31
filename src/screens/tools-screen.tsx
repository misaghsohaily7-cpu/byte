"use client";

/**
 * /tools — BYTE LAB hub (CHANGE 2 item 4).
 * Window-panel cards, one per lab module. DOUGH.CALC is live (mustard
 * accent, links to /tools/dough); the other three are disabled slots
 * with mono SOON chips until their CHANGE lands.
 */

import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Calculator, Droplets, Layers, Scale } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, getVertical } from "@/data";
import { getVerticalColor } from "@/lib/vertical-colors";
import { usePageMeta } from "@/hooks/use-page-meta";
import { cn } from "@/lib/utils";

interface LabModule {
  /** mono module id — stays EN in both languages, like FERMENT.SYS */
  id: string;
  /** localized display name (active modules only) */
  nameFa?: string;
  to?: string;
  active: boolean;
  icon: typeof Calculator;
  /** owner world — shows as the little color square */
  vertical: string;
  descFa: string;
  descEn: string;
}

export function ToolsScreen() {
  const { t, isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;
  usePageMeta({
    titleFa: "آزمایشگاه بایت — BYTE LAB",
    titleEn: "BYTE LAB — Tools",
    descriptionFa: ui.sub_fa,
    descriptionEn: ui.sub_en,
  });

  const MODULES: LabModule[] = [
    {
      id: "DOUGH.CALC",
      nameFa: ui.dough_name_fa,
      to: "/tools/dough",
      active: true,
      icon: Calculator,
      vertical: "bakery",
      descFa: ui.dough_desc_fa,
      descEn: ui.dough_desc_en,
    },
    {
      id: "RATIO.LAB",
      active: false,
      icon: Scale,
      vertical: "coffee",
      descFa: ui.soon_note_fa,
      descEn: ui.soon_note_en,
    },
    {
      id: "LAMINATION.CALC",
      active: false,
      icon: Layers,
      vertical: "pastry",
      descFa: ui.soon_note_fa,
      descEn: ui.soon_note_en,
    },
    {
      id: "DILUTION.SYS",
      active: false,
      icon: Droplets,
      vertical: "cold-bar",
      descFa: ui.soon_note_fa,
      descEn: ui.soon_note_en,
    },
  ];

  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <div className="flex flex-1 flex-col">
      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
            {ui.kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">{t(ui, "title")}</h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{t(ui, "sub")}</p>
        </div>
      </section>

      {/* ---------------- module grid ---------------- */}
      <section aria-label={t(ui, "title")} className="bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-5 px-4 py-10 sm:grid-cols-2 sm:px-6 md:py-14">
          {MODULES.map((m) => {
            const Icon = m.icon;
            const vertical = getVertical(m.vertical);
            const color = getVerticalColor(vertical?.color ?? "mustard");

            const titleBar = (
              <div className="flex items-center justify-between gap-2 border-b-2 border-ink bg-ink px-3 py-2">
                {/* window chrome dots */}
                <span aria-hidden className="flex gap-1">
                  <span className="h-2 w-2 bg-brand" />
                  <span className="h-2 w-2 bg-mustard" />
                  <span className="h-2 w-2 bg-leaf" />
                </span>
                <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-cream">
                  {m.id}
                </span>
                <span
                  className={cn(
                    "border border-cream/40 px-1.5 py-0.5 font-pixel text-[8px] leading-none",
                    m.active ? "bg-mustard text-ink" : "text-cream/70",
                  )}
                >
                  {m.active ? t(ui, "status_active") : t(ui, "status_soon")}
                </span>
              </div>
            );

            const body = (
              <>
                <div className="flex items-start gap-3 p-4">
                  <span
                    className={cn(
                      "flex h-11 w-11 shrink-0 items-center justify-center border-2 border-ink",
                      m.active ? "bg-mustard text-ink" : "bg-cream text-ink-soft",
                    )}
                  >
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold leading-snug">
                      {m.active ? (isFa ? m.nameFa : m.id) : m.id}
                    </h2>
                    <p className="mt-1 text-sm leading-6 text-ink-soft">
                      {isFa ? m.descFa : m.descEn}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between border-t-2 border-dashed border-line px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                    <span aria-hidden className={cn("inline-block h-2 w-2 border border-ink", color.bg)} />
                    {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : m.vertical}
                  </span>
                  {m.active && (
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-brand-deep">
                      {t(ui, "status_active")}
                      <Arrow className="h-3.5 w-3.5" aria-hidden />
                    </span>
                  )}
                </div>
              </>
            );

            return m.active ? (
              <Link
                key={m.id}
                to={m.to ?? "/tools"}
                className="group block border-2 border-ink bg-surface shadow-hard hover-lift"
              >
                {titleBar}
                {body}
              </Link>
            ) : (
              <div
                key={m.id}
                aria-disabled="true"
                className="border-2 border-ink bg-surface shadow-hard hover-lift opacity-80"
              >
                {titleBar}
                {body}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
