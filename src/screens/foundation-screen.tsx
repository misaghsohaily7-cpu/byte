"use client";

/**
 * DEV HARNESS (moved to /foundation in step 3).
 * Verifies: design tokens, all five fonts, RTL/LTR switch (FA default),
 * physical-key buttons, hard shadows and the CRUMB mascot — plus the
 * live data-layer terminal from step 2. The real home lives at /.
 */

import { useState } from "react";
import { useLanguage } from "@/context/language-context";
import {
  UI,
  formulaHydration,
  formulaSalt,
  getDataStats,
  getFeaturedRecipe,
} from "@/data";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { RetroButton } from "@/components/retro/retro-button";

const PALETTE_SWATCHES = [
  { token: "cream", hex: "#F6F0E1", bg: "bg-cream" },
  { token: "surface", hex: "#FFFDF6", bg: "bg-surface" },
  { token: "surface-dim", hex: "#EDE4CD", bg: "bg-surface-dim" },
  { token: "ink", hex: "#211A12", bg: "bg-ink" },
  { token: "brand", hex: "#E8432D", bg: "bg-brand" },
  { token: "mustard", hex: "#F2B72E", bg: "bg-mustard" },
  { token: "leaf", hex: "#2E9C5C", bg: "bg-leaf" },
  { token: "crust", hex: "#7A4A2B", bg: "bg-crust" },
] as const;

function SectionTitle({ children }: { children: string }) {
  return (
    <h2 className="mb-4 flex items-center gap-3 font-mono text-xs font-bold uppercase tracking-[0.2em] text-brand-deep">
      <span aria-hidden className="inline-block h-3 w-3 bg-brand" />
      {children}
    </h2>
  );
}

export function FoundationScreen() {
  const { t, lang } = useLanguage();
  const ui = UI.foundation as Record<string, string>;
  const site = UI.site as Record<string, string>;
  const [presses, setPresses] = useState(0);

  // live proof the data layer works (step 2)
  const stats = getDataStats();
  const featured = getFeaturedRecipe();
  const sample = featured.variations[0];
  const dataLines = [
    `> LOAD recipes.json ........ OK (${String(stats.families).padStart(2, "0")} FAMILIES · ${String(stats.variations).padStart(2, "0")} VARIATIONS)`,
    `> LOAD articles.json ....... OK (${String(stats.articles).padStart(2, "0")} ARTICLES)`,
    `> LOAD verticals.json ...... OK (${String(stats.worlds).padStart(2, "0")} WORLDS)`,
    `> LOAD ingredients.json .... OK (${String(stats.ingredients).padStart(2, "0")} ITEMS)`,
    `> SAMPLE ${featured.slug}/${sample.slug}`,
    `  HYD ${String(formulaHydration(sample.formula)).padStart(3, "0")}% · SALT ${formulaSalt(sample.formula)}% · ${sample.fermentation.time_h}H @ ${sample.fermentation.temp_c}°C → PASS`,
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6">
        {/* ------- hero ------- */}
        <section
          aria-label={t(ui, "hero_title")}
          className="grid items-center gap-8 border-b-2 border-ink py-10 md:grid-cols-[1fr_auto] md:py-14"
        >
          <div>
            <p className="mb-3 font-mono text-xs font-semibold uppercase tracking-[0.25em] text-brand-deep">
              {t(ui, "hero_kicker")}
            </p>
            <h1 className="font-display text-4xl font-bold leading-[1.1] sm:text-5xl md:text-6xl">
              {t(ui, "hero_title")}
            </h1>
            <p className="mt-5 max-w-[65ch] text-start text-base leading-8 text-ink-soft md:text-lg">
              {t(ui, "hero_text")}
            </p>
            <p className="mt-4 max-w-[65ch] text-start font-mono text-xs leading-6 text-ink-soft">
              {t(ui, "rtl_check")}
            </p>
          </div>
          <div className="justify-self-center md:justify-self-end">
            <PixelCrumb size={140} className="drop-shadow-none" />
            <p className="mt-3 text-center font-pixel text-[9px] text-ink-soft">CRUMB v1.0</p>
          </div>
        </section>

        {/* ------- palette ------- */}
        <section aria-label={t(ui, "palette")} className="border-b-2 border-ink py-10">
          <SectionTitle>{t(ui, "palette")}</SectionTitle>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {PALETTE_SWATCHES.map((s) => (
              <div
                key={s.token}
                className="border-2 border-ink bg-surface p-3 shadow-hard hover-lift"
              >
                <div aria-hidden className={`h-10 w-full border-2 border-ink ${s.bg}`} />
                <p className="mt-2 font-mono text-[11px] font-semibold">{s.hex}</p>
                <p className="font-mono text-[10px] text-ink-soft">--color-{s.token}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ------- typography ------- */}
        <section aria-label={t(ui, "type")} className="border-b-2 border-ink py-10">
          <SectionTitle>{t(ui, "type")}</SectionTitle>
          <div className="flex flex-col gap-4">
            <div className="border-2 border-ink bg-surface p-4">
              <p className="font-display text-2xl font-bold sm:text-3xl">
                {lang === "fa" ? ui.type_display_fa : ui.type_display_en}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                font-display
              </p>
            </div>
            <div className="border-2 border-ink bg-surface p-4">
              <p className="text-lg leading-8">{ui.type_body_fa}</p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                font-body (fa) · vazirmatn
              </p>
            </div>
            <div className="border-2 border-ink bg-surface p-4">
              <p dir="ltr" className="text-start font-mono text-base font-semibold">
                {ui.type_mono}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                font-mono · all numbers & formulas
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 border-2 border-ink bg-surface p-4">
              <span
                aria-hidden
                className="inline-block border-2 border-ink bg-ink px-2 py-1 font-pixel text-[10px] leading-none text-mustard"
              >
                {ui.type_pixel}
              </span>
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                {t(ui, "type_pixel_label")}
              </p>
            </div>
          </div>
        </section>

        {/* ------- buttons ------- */}
        <section aria-label={t(ui, "buttons")} className="border-b-2 border-ink py-10">
          <SectionTitle>{t(ui, "buttons")}</SectionTitle>
          <div className="flex flex-wrap items-center gap-4">
            <RetroButton tone="primary" onClick={() => setPresses((n) => n + 1)}>
              {t(ui, "press_me")}
            </RetroButton>
            <RetroButton tone="secondary">{t(ui, "buttons")}</RetroButton>
            <RetroButton tone="success">OK</RetroButton>
            <RetroButton tone="mustard">RETRO</RetroButton>
            <RetroButton tone="secondary" disabled>
              {t(ui, "disabled")}
            </RetroButton>
            <span className="border-2 border-ink bg-surface px-3 py-2 font-mono text-sm font-bold shadow-hard">
              {t(ui, "press_count")}: {String(presses).padStart(3, "0")}
            </span>
          </div>
        </section>

        {/* ------- shape / image frame ------- */}
        <section aria-label={t(ui, "shape")} className="border-b-2 border-ink py-10">
          <SectionTitle>{t(ui, "shape")}</SectionTitle>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="border-2 border-ink bg-surface p-4 shadow-hard hover-lift">
              <div className="relative border-2 border-ink bg-surface-dim">
                {/* placeholder photo area (real imagery comes with recipes) */}
                <div
                  aria-hidden
                  className="flex aspect-[4/3] items-center justify-center bg-surface-dim"
                >
                  <PixelCrumb size={72} title="" />
                </div>
                <span className="sticker absolute top-2 start-2">{ui.frame_label}</span>
              </div>
              <p className="mt-3 font-mono text-xs text-ink-soft">{t(ui, "frame_caption")}</p>
            </div>
            <div className="border-2 border-ink bg-surface-dim p-6 shadow-hard hover-lift">
              <p className="font-display text-xl font-bold">{t(site, "tagline")}</p>
              <p className="mt-2 font-mono text-xs leading-6 text-ink-soft">
                2px ink borders · square corners (0–2px) · hard offset shadows · no blur · no
                gradients · no rounded cards
              </p>
              <ul className="mt-4 space-y-2 font-mono text-xs">
                <li className="flex items-center gap-2">
                  <span aria-hidden className="inline-block h-2 w-2 bg-brand" />
                  BAKERY = mustard
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden className="inline-block h-2 w-2 bg-mustard" />
                  PASTRY = brand red
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden className="inline-block h-2 w-2 bg-crust" />
                  COFFEE = crust
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden className="inline-block h-2 w-2 bg-leaf" />
                  COLD BAR = leaf
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* ------- data layer check (step 2) ------- */}
        <section aria-label={t(ui, "data_title")} className="border-b-2 border-ink py-10">
          <SectionTitle>{t(ui, "data_title")}</SectionTitle>
          <div
            dir="ltr"
            className="border-2 border-ink bg-ink p-4 font-mono text-[11px] leading-6 text-cream shadow-hard sm:p-6 sm:text-xs"
          >
            {dataLines.map((line) => (
              <p key={line} className={line.includes("→ PASS") ? "text-mustard" : undefined}>
                {line}
              </p>
            ))}
            <p aria-hidden className="animate-blink text-brand">█</p>
          </div>
          <p className="mt-3 max-w-[70ch] font-mono text-xs leading-6 text-ink-soft">
            {t(ui, "data_note")}
          </p>
        </section>

        {/* ------- next step note ------- */}
        <section className="flex flex-col items-center gap-4 py-10 text-center sm:flex-row sm:text-start">
          <PixelCrumb size={64} />
          <p className="max-w-[70ch] font-mono text-xs leading-6 text-ink-soft">
            {t(ui, "note")}
          </p>
        </section>
    </main>
  );
}
