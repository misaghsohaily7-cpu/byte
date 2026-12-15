"use client";

/**
 * /tools — BYTE LAB hub (MEGA P3). Data-driven from CALCULATOR REGISTRY.
 * Crisp 3-column calculator grid on desktop with vertical accent border,
 * clean Estedad Persian typography, and proper h2 -> h3 heading hierarchy.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { LockKeyhole, Sparkles } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { CALCULATORS, CALCULATOR_CATEGORIES, getCalculatorCategoryKey, type CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";
import { toPersianDigits } from "@/lib/design/numbers";
import { cn } from "@/lib/utils";
import { SectionActionLink } from "@/components/retro/action-link";
import { ToolCard } from "@/components/retro/byte-card";
import { PageHero } from "@/components/layout/page-hero";
import {
  CatalogSidebarLayout,
  FilterSidebarGroup,
  FilterSidebarOption,
} from "@/components/layout/catalog-sidebar-layout";
import { PageSection } from "@/components/layout/page-section";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Surface } from "@/components/ui/surface";
import type { ClubFeaturePolicy, ClubTier } from "@/lib/club-policy";

export function ToolsScreen({ toolPolicies, featurePolicies, accessLevel }: {
  toolPolicies: Record<string, ClubFeaturePolicy>;
  featurePolicies: Record<string, ClubFeaturePolicy>;
  accessLevel: string;
}) {
  const { getVertical } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.tools as Record<string, string>;
  const [tierFilter, setTierFilter] = useState<"all" | "free" | "member">("all");

  const { freeCount, memberCount, lockedLiveToolsCount } = useMemo(() => {
    let free = 0;
    let member = 0;
    let locked = 0;
    for (const tool of CALCULATORS) {
      const policy = toolPolicies[tool.slug];
      if (!policy?.showInHub) continue;
      const active = tool.status === "live" && policy.status === "active" && policy.usageEnabled;
      const isMemberTool = policy.minAccessLevel !== "public";
      if (isMemberTool) {
        member += 1;
      } else {
        free += 1;
      }
      if (active && !isAccessAllowed(accessLevel, policy.minAccessLevel)) {
        locked += 1;
      }
    }
    const studioPolicy = featurePolicies["production-workbench"];
    if (studioPolicy?.showInHub) {
      if (studioPolicy.minAccessLevel !== "public") {
        member += 1;
      } else {
        free += 1;
      }
      if (
        studioPolicy.status === "active" &&
        studioPolicy.usageEnabled &&
        !isAccessAllowed(accessLevel, studioPolicy.minAccessLevel)
      ) {
        locked += 1;
      }
    }
    return { freeCount: free, memberCount: member, lockedLiveToolsCount: locked };
  }, [accessLevel, featurePolicies, toolPolicies]);

  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={ui.kicker}
        title={t(ui, "title")}
        description={t(ui, "sub")}
      />

      {/* ---------------- grouped tools from the registry ---------------- */}
      <PageSection
        tone="dim"
        border="none"
        ariaLabel={t(ui, "title")}
        containerClassName="py-5 sm:py-8 md:py-10 2xl:max-w-[1280px]"
      >
        <CatalogSidebarLayout
          sidebarTitle={isFa ? "فیلتر و دسته‌های ابزار" : "Filter & categories"}
          sidebarLabel={isFa ? "دسته‌بندی و فیلتر ابزارها" : "Tool categories and filters"}
          activeFilterCount={tierFilter !== "all" ? 1 : 0}
          onClearAll={() => setTierFilter("all")}
          clearLabel={isFa ? "همه" : "All"}
          isFa={isFa}
          sidebar={
            <>
              {memberCount > 0 && freeCount > 0 && (
                <FilterSidebarGroup title={isFa ? "سطح دسترسی" : "Access tier"}>
                  <div
                    role="group"
                    aria-label={isFa ? "فیلتر سطح دسترسی ابزارها" : "Filter tools by access tier"}
                    className="space-y-1.5"
                  >
                    {(
                      [
                        { id: "all", fa: "همه ابزارها", en: "All", count: freeCount + memberCount },
                        { id: "free", fa: "رایگان", en: "Free", count: freeCount },
                        { id: "member", fa: "ویژه اعضا", en: "Members", count: memberCount },
                      ] as const
                    ).map((pill) => {
                      const active = tierFilter === pill.id;
                      const countStr = isFa ? toPersianDigits(String(pill.count)) : String(pill.count);
                      return (
                        <FilterSidebarOption
                          key={pill.id}
                          active={active}
                          ariaPressed={active}
                          onClick={() => setTierFilter(pill.id)}
                          label={isFa ? pill.fa : pill.en}
                          count={countStr}
                        />
                      );
                    })}
                  </div>
                </FilterSidebarGroup>
              )}

              <FilterSidebarGroup title={isFa ? "دسته‌بندی ابزارها" : "Tool categories"}>
                <nav
                  aria-label={isFa ? "دسته‌بندی ابزارها" : "Tool categories"}
                  className="space-y-1.5"
                >
                  {CALCULATOR_CATEGORIES.map((category) => (
                    <FilterSidebarOption
                      key={category.key}
                      href={`#tools-${category.key}`}
                      label={isFa ? category.labelFa : category.labelEn}
                    />
                  ))}
                </nav>
              </FilterSidebarGroup>
            </>
          }
        >
          {CALCULATOR_CATEGORIES.map((category) => {
          const tools = CALCULATORS.filter((tool) => {
            if (getCalculatorCategoryKey(tool) !== category.key) return false;
            const policy = toolPolicies[tool.slug];
            if (!policy?.showInHub) return false;
            if (tierFilter === "free") return policy.minAccessLevel === "public";
            if (tierFilter === "member") return policy.minAccessLevel !== "public";
            return true;
          });
          const studioPolicy = featurePolicies["production-workbench"];
          if (category.key === "professional") {
            if (!studioPolicy?.showInHub || tierFilter === "free") return null;
            const studioActive = studioPolicy.status === "active" && studioPolicy.usageEnabled;
            const studioCard = (
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
                <span className="min-w-0 flex-1">
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.24em] text-brand-deep">
                    BYTE STUDIO · WORKSHOP
                  </span>
                  <span className="mt-1 block font-display text-xl font-bold">
                    {isFa ? "کارگاه هزینه و تولید" : "Production & costing workshop"}
                  </span>
                  <span className="mt-1 block text-sm text-ink-soft">
                    {isFa
                      ? "نسخه‌بندی فرمول، مقایسهٔ سناریو، هزینهٔ مواد و برگهٔ تولید"
                      : "Formula versioning, scenario comparison, ingredient costing and production sheets"}
                  </span>
                </span>
                <Badge
                  variant="mustard"
                  className="px-4 py-2 font-body text-xs font-bold transition-colors duration-100 group-hover:bg-surface group-hover:text-ink"
                >
                  {studioActive
                    ? isFa
                      ? "ورود به کارگاه"
                      : "Open workshop"
                    : studioPolicy.status === "soon"
                      ? isFa
                        ? "به‌زودی"
                        : "Coming soon"
                      : isFa
                        ? "موقتاً غیرفعال"
                        : "Temporarily unavailable"}
                </Badge>
              </div>
            );
            return (
              <section
                key={category.key}
                id="tools-professional"
                aria-labelledby="tools-title-professional"
                className="scroll-mt-24 border-t-2 border-line py-7"
              >
                <h2 id="tools-title-professional" className="mb-4 font-display text-xl font-bold">
                  {isFa ? category.labelFa : category.labelEn}
                </h2>
                {studioActive ? (
                  <Surface
                    variant="raised"
                    interactive
                    asChild
                    className="group block border-2 border-border border-s-4 border-s-brand-deep bg-secondary-background shadow-shadow transition-colors duration-100 hover:bg-mustard hover:text-ink-on-accent"
                  >
                    <Link href="/tools/production">{studioCard}</Link>
                  </Surface>
                ) : (
                  <Card aria-disabled="true" className="gap-0 border-s-4 border-s-brand-deep py-0 opacity-85">
                    {studioCard}
                  </Card>
                )}
              </section>
            );
          }

          if (tools.length === 0) return null;
          return (
            <section
              key={category.key}
              id={`tools-${category.key}`}
              aria-labelledby={`tools-title-${category.key}`}
              className="scroll-mt-24 border-t-2 border-line py-7 first:border-t-0 first:pt-0"
            >
              <h2 id={`tools-title-${category.key}`} className="mb-4 font-display text-xl font-bold">
                {isFa ? category.labelFa : category.labelEn}
                <span
                  className={cn(
                    "ms-2 text-ink-soft",
                    isFa ? "font-body text-xs font-semibold" : "font-mono text-xs",
                  )}
                >
                  {isFa ? toPersianDigits(String(tools.length)) : String(tools.length).padStart(2, "0")}
                </span>
              </h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {tools.map((m: CalculatorDefinition) => {
                  const Icon = CALCULATOR_ICONS[m.icon];
                  const itemPolicy = toolPolicies[m.slug];
                  const active = m.status === "live" && itemPolicy?.status === "active" && itemPolicy.usageEnabled;
                  const allowed = active && isAccessAllowed(accessLevel, itemPolicy.minAccessLevel);
                  const vertical = getVertical(m.vertical);
                  const statusNotice = !active
                    ? itemPolicy?.status === "disabled"
                      ? isFa
                        ? "موقتاً غیرفعال"
                        : "Temporarily unavailable"
                      : t(ui, "status_soon")
                    : !allowed
                      ? isFa
                        ? "عضویت لازم"
                        : "Membership required"
                      : null;

                  return (
                    <ToolCard
                      key={m.id}
                      href={active ? `/tools/${m.slug}` : undefined}
                      icon={<Icon className="h-5 w-5" aria-hidden />}
                      name={isFa ? m.nameFa : m.nameEn}
                      description={isFa ? m.descFa : m.descEn}
                      verticalColor={vertical?.color ?? "mustard"}
                      verticalLabel={vertical ? (isFa ? vertical.name_fa : vertical.name_en) : m.vertical}
                      statusNotice={statusNotice}
                      ctaLabel={active && allowed ? (isFa ? "باز کردن ابزار" : "Open tool") : null}
                      lockedLabel={
                        active && !allowed
                          ? isFa
                            ? itemPolicy.ctaFa || "بایت کلاب"
                            : itemPolicy.ctaEn || "BYTE LAB"
                          : null
                      }
                      isFa={isFa}
                      disabled={!active}
                    />
                  );
                })}
              </div>
            </section>
            );
          })}

          {lockedLiveToolsCount > 0 && (
            <Surface variant="raised" className="mt-6 border-2 border-border bg-cream p-5 shadow-shadow sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-base border-2 border-border bg-mustard text-ink-on-accent shadow-hard-xs">
                    <LockKeyhole className="size-5" aria-hidden />
                  </span>
                  <div>
                    <p className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">
                      <Sparkles className="size-3.5" aria-hidden />
                      BYTE LAB · STUDIO TOOLS
                    </p>
                    <p className="mt-1 font-display text-lg font-bold">
                      {isFa
                        ? `${toPersianDigits(String(lockedLiveToolsCount))} ابزار تخصصی دیگر با عضویت باز می‌شود`
                        : `${lockedLiveToolsCount} more specialized calculators unlock with membership`}
                    </p>
                    <p className="mt-1 text-xs leading-6 text-ink-soft sm:text-sm">
                      {isFa
                        ? "با عضویت آزمایشگاه یا استودیو، به محاسبه‌گرهای حرفه‌ای و کارگاه تولید دسترسی کامل دارید."
                        : "Upgrade to BYTE LAB or BYTE STUDIO to unlock advanced formula and costing calculators."}
                    </p>
                  </div>
                </div>
                <SectionActionLink
                  href="/club?from=tools"
                  label={isFa ? "مقایسه پلن‌های عضویت" : "Compare membership plans"}
                  isFa={isFa}
                  intent="browse-all"
                  size="sm"
                />
              </div>
            </Surface>
          )}
        </CatalogSidebarLayout>
      </PageSection>
    </div>
  );
}

function isAccessAllowed(actual: string, required: ClubTier): boolean {
  const rank: Record<ClubTier, number> = { public: 0, club: 1, pro: 2 };
  return actual in rank && rank[actual as ClubTier] >= rank[required];
}
