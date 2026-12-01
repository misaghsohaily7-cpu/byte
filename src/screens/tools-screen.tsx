"use client";

/**
 * /tools — BYTE LAB hub (MEGA P3). The card grid is DATA-DRIVEN from the
 * CALCULATOR REGISTRY (src/lib/tools/calculator-registry.ts) — the single
 * source of truth every calculator surface shares. A "live" entry links to
 * /tools/<slug>; a "soon" entry renders a disabled card with a SOON chip and
 * its route 404s. Adding a calculator = one registry entry — no JSX here.
 * (The old lab-modules.json + LAB_MODULES getters are deleted.)
 * Page-level metadata is rendered server-side by src/app/tools/page.tsx.
 */

import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { CALCULATORS, CALCULATOR_CATEGORIES, getCalculatorCategoryKey, type CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";
import { getVerticalColor } from "@/lib/vertical-colors";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/layout/page-hero";
import { PageSection } from "@/components/layout/page-section";
import { VerticalPixelMark } from "@/components/brand/vertical-pixel-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { ClubFeaturePolicy, ClubTier } from "@/lib/club-policy";

export function ToolsScreen({ toolPolicies, featurePolicies, accessLevel }: {
  toolPolicies: Record<string, ClubFeaturePolicy>;
  featurePolicies: Record<string, ClubFeaturePolicy>;
  accessLevel: string;
}) {
  const { getVertical } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;

  const Arrow = isFa ? ArrowLeft : ArrowRight;

  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={ui.kicker}
        title={t(ui, "title")}
        description={t(ui, "sub")}
      />

      {/* ---------------- grouped tools from the registry ---------------- */}
      <PageSection tone="dim" border="none" ariaLabel={t(ui, "title")} containerClassName="py-8 md:py-12">
        <nav aria-label={isFa ? "دسته‌بندی ابزارها" : "Tool categories"} dir={isFa ? "rtl" : "ltr"} className="mb-8 inline-flex max-w-full items-center gap-1.5 overflow-x-auto rounded-base border-2 border-border bg-secondary-background p-1.5 shadow-shadow">
          {CALCULATOR_CATEGORIES.map((category) => (
            <Button key={category.key} asChild variant="outline" size="sm" className="min-h-10 shrink-0 hover:bg-mustard hover:text-ink-on-accent sm:min-h-9">
              <a href={`#tools-${category.key}`}>{isFa ? category.labelFa : category.labelEn}</a>
            </Button>
          ))}
        </nav>
        {CALCULATOR_CATEGORIES.map((category) => {
          const tools = CALCULATORS.filter((tool) => getCalculatorCategoryKey(tool) === category.key && toolPolicies[tool.slug]?.showInHub);
          const studioPolicy = featurePolicies["production-workbench"];
          if (category.key === "professional") {
            if (!studioPolicy?.showInHub) return null;
            const studioActive = studioPolicy.status === "active" && studioPolicy.usageEnabled;
            const studioCard = <div className="flex flex-wrap items-center justify-between gap-4 p-5">
              <span>
                <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-brand-deep">BYTE STUDIO · WORKSHOP</span>
                <span className="mt-1 block font-display text-xl font-bold">{isFa ? "کارگاه هزینه و تولید" : "Production & costing workshop"}</span>
                <span className="mt-1 block text-sm text-ink-soft">{isFa ? "نسخه‌بندی فرمول، مقایسهٔ سناریو، هزینهٔ مواد و برگهٔ تولید" : "Formula versioning, scenario comparison, ingredient costing and production sheets"}</span>
              </span>
              <Badge variant="mustard" className="px-4 py-2 text-xs font-bold">{studioActive ? (isFa ? "ورود به کارگاه" : "Open workshop") : studioPolicy.status === "soon" ? (isFa ? "به‌زودی" : "Coming soon") : (isFa ? "موقتاً غیرفعال" : "Temporarily unavailable")}</Badge>
            </div>;
            return <section key={category.key} id="tools-professional" aria-labelledby="tools-title-professional" className="scroll-mt-24 border-t-2 border-line py-7">
              <h2 id="tools-title-professional" className="mb-4 font-display text-xl font-bold">{isFa ? category.labelFa : category.labelEn}</h2>
              {studioActive ? <Link href="/tools/production" className="hover-lift group block rounded-base border-2 border-border bg-secondary-background shadow-shadow transition-colors hover:bg-mustard hover:text-ink-on-accent">{studioCard}</Link> : <Card aria-disabled="true" className="gap-0 py-0 opacity-85">{studioCard}</Card>}
            </section>;
          }
          if (tools.length === 0) return null;
          return <section key={category.key} id={`tools-${category.key}`} aria-labelledby={`tools-title-${category.key}`} className="scroll-mt-24 border-t-2 border-line py-7 first:border-t-0 first:pt-0">
            <h2 id={`tools-title-${category.key}`} className="mb-4 font-display text-xl font-bold">{isFa ? category.labelFa : category.labelEn}<span className="ms-2 font-mono text-xs text-ink-soft">{String(tools.length).padStart(2, "0")}</span></h2>
            <div className="grid gap-5 sm:grid-cols-2">
        {tools.map((m: CalculatorDefinition) => {
          const Icon = CALCULATOR_ICONS[m.icon];
          const itemPolicy = toolPolicies[m.slug];
          const active = m.status === "live" && itemPolicy?.status === "active" && itemPolicy.usageEnabled;
          const allowed = active && isAccessAllowed(accessLevel, itemPolicy.minAccessLevel);
          const vertical = getVertical(m.vertical);
          const color = getVerticalColor(vertical?.color ?? "mustard");

          const titleBar = (
            <div className="flex items-center justify-between gap-2 border-b-2 border-border bg-ink px-3 py-2">
              {/* window chrome dots */}
              <VerticalPixelMark />
              <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-cream">
                {m.id}
              </span>
              <Badge
                variant={active ? "mustard" : "outline"}
                size="sm"
                dir={isFa ? "rtl" : "ltr"}
                className={cn(
                  "shrink-0 font-bold",
                  !active && "border-cream/40 bg-transparent text-cream/85",
                )}
              >
                {active ? (allowed ? t(ui, "status_active") : (isFa ? "عضویت لازم است" : "Membership required")) : itemPolicy?.status === "disabled" ? (isFa ? "موقتاً غیرفعال" : "Temporarily unavailable") : t(ui, "status_soon")}
              </Badge>
            </div>
          );

          const body = (
            <>
              <div className="flex items-start gap-3 p-4">
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-base border-2 border-border",
                    active ? "bg-mustard text-ink-on-accent" : "bg-cream text-ink-soft",
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold leading-snug">
                    {isFa ? m.nameFa : m.nameEn}
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-ink-soft">
                    {isFa ? m.descFa : m.descEn}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between border-t-2 border-dashed border-line px-4 py-2.5">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                  <span
                    aria-hidden
                    {...color.data}
                    className="inline-block h-2 w-2 rounded-[2px] border border-border bg-[var(--vertical-primary)]"
                  />
                  {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : m.vertical}
                </span>
                {active && allowed && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-widest text-brand-deep">
                    {t(ui, "status_active")}
                    <Arrow className="h-3.5 w-3.5" aria-hidden />
                  </span>
                )}
                {active && !allowed && (
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-ink-soft">{isFa ? itemPolicy.ctaFa || "BYTE LAB" : itemPolicy.ctaEn || "BYTE LAB"}</span>
                )}
              </div>
            </>
          );

          return active ? (
            <Link
              key={m.id}
              href={`/tools/${m.slug}`}
              className="hover-lift group block overflow-hidden rounded-base border-2 border-border bg-secondary-background shadow-shadow"
            >
              {titleBar}
              {body}
            </Link>
          ) : (
            <Card
              key={m.id}
              aria-disabled="true"
              className="gap-0 overflow-hidden py-0 opacity-80"
            >
              {titleBar}
              {body}
            </Card>
          );
        })}
            </div>
          </section>;
        })}
      </PageSection>
    </div>
  );
}

function isAccessAllowed(actual: string, required: ClubTier): boolean {
  const rank: Record<ClubTier, number> = { public: 0, club: 1, pro: 2 };
  return actual in rank && rank[actual as ClubTier] >= rank[required];
}
