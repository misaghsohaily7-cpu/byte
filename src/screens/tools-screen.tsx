"use client";

/**
 * /tools — BYTE LAB hub (MEGA P3). Data-driven from CALCULATOR REGISTRY.
 * Crisp 3-column calculator grid on desktop with vertical accent border,
 * clean Estedad Persian typography, and proper h2 -> h3 heading hierarchy.
 */

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, LockKeyhole, Sparkles } from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { CALCULATORS, CALCULATOR_CATEGORIES, getCalculatorCategoryKey, type CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { CALCULATOR_ICONS } from "@/lib/tools/calculator-icons";
import { toPersianDigits } from "@/lib/design/numbers";
import { getVerticalColor } from "@/lib/vertical-colors";
import { cn } from "@/lib/utils";
import { PageHero } from "@/components/layout/page-hero";
import { PageSection } from "@/components/layout/page-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  const Arrow = isFa ? ArrowLeft : ArrowRight;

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
      <PageSection tone="dim" border="none" ariaLabel={t(ui, "title")} containerClassName="py-8 md:py-10">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label={isFa ? "دسته‌بندی ابزارها" : "Tool categories"}
            dir={isFa ? "rtl" : "ltr"}
            className="inline-flex max-w-full items-center gap-1.5 overflow-x-auto rounded-base border-2 border-border bg-secondary-background p-1.5 shadow-shadow"
          >
            {CALCULATOR_CATEGORIES.map((category) => (
              <Button
                key={category.key}
                asChild
                variant="outline"
                size="sm"
                className="min-h-10 shrink-0 font-body text-xs font-semibold normal-case tracking-normal hover:bg-mustard hover:text-ink-on-accent sm:min-h-9"
              >
                <a href={`#tools-${category.key}`}>{isFa ? category.labelFa : category.labelEn}</a>
              </Button>
            ))}
          </nav>

          {memberCount > 0 && freeCount > 0 && (
            <div
              role="group"
              aria-label={isFa ? "فیلتر سطح دسترسی ابزارها" : "Filter tools by access tier"}
              className="inline-flex flex-wrap items-center gap-1.5 rounded-base border-2 border-border bg-surface p-1.5 shadow-hard-xs"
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
                  <Button
                    key={pill.id}
                    type="button"
                    size="xs"
                    variant={active ? "ink" : "outline"}
                    aria-pressed={active}
                    onClick={() => setTierFilter(pill.id)}
                    className="gap-1.5 font-body text-xs font-bold"
                  >
                    <span>{isFa ? pill.fa : pill.en}</span>
                    <span dir="ltr" className="font-mono text-[10px] opacity-80">
                      {countStr}
                    </span>
                  </Button>
                );
              })}
            </div>
          )}
        </div>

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
              <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                <span>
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
                <Badge variant="mustard" className="px-4 py-2 font-body text-xs font-bold">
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
                className="scroll-mt-[calc(var(--site-header-height,4rem)+1rem)] border-t-2 border-line py-7"
              >
                <h2 id="tools-title-professional" className="mb-4 font-display text-xl font-bold">
                  {isFa ? category.labelFa : category.labelEn}
                </h2>
                {studioActive ? (
                  <Link
                    href="/tools/production"
                    className="hover-lift group block rounded-base border-2 border-border border-s-4 border-s-brand-deep bg-secondary-background shadow-shadow transition-colors hover:bg-mustard hover:text-ink-on-accent"
                  >
                    {studioCard}
                  </Link>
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
              className="scroll-mt-[calc(var(--site-header-height,4rem)+1rem)] border-t-2 border-line py-7 first:border-t-0 first:pt-0"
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
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {tools.map((m: CalculatorDefinition) => {
                  const Icon = CALCULATOR_ICONS[m.icon];
                  const itemPolicy = toolPolicies[m.slug];
                  const active = m.status === "live" && itemPolicy?.status === "active" && itemPolicy.usageEnabled;
                  const allowed = active && isAccessAllowed(accessLevel, itemPolicy.minAccessLevel);
                  const vertical = getVertical(m.vertical);
                  const color = getVerticalColor(vertical?.color ?? "mustard");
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

                  const cardBody = (
                    <>
                      <div className="flex flex-1 flex-col p-4 pb-3">
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <span
                            className={cn(
                              "flex size-10 shrink-0 items-center justify-center rounded-base border-2 border-border",
                              active
                                ? "bg-[var(--vertical-muted)] text-[var(--vertical-primary)]"
                                : "bg-cream text-ink-soft",
                            )}
                          >
                            <Icon className="h-5 w-5" aria-hidden />
                          </span>
                          {statusNotice && (
                            <Badge
                              variant="outline"
                              size="sm"
                              dir={isFa ? "rtl" : "ltr"}
                              className="shrink-0 font-body text-[11px] font-bold text-ink-soft"
                            >
                              {statusNotice}
                            </Badge>
                          )}
                        </div>
                        <h3 className="font-display text-base font-bold leading-snug">
                          {isFa ? m.nameFa : m.nameEn}
                        </h3>
                        <p className="mt-1.5 flex-1 text-xs leading-6 text-ink-soft sm:text-sm">
                          {isFa ? m.descFa : m.descEn}
                        </p>
                      </div>
                      <div className="mt-auto flex items-center justify-between border-t border-line px-4 py-2.5">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 text-ink-soft",
                            isFa ? "font-body text-xs font-medium" : "font-mono text-[10px] uppercase tracking-widest",
                          )}
                        >
                          <span
                            aria-hidden
                            className="inline-block h-2 w-2 rounded-[2px] border border-border bg-[var(--vertical-primary)]"
                          />
                          {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : m.vertical}
                        </span>
                        {active && allowed ? (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 text-brand-deep",
                              isFa
                                ? "font-body text-xs font-bold"
                                : "font-mono text-[10px] font-bold uppercase tracking-widest",
                            )}
                          >
                            {isFa ? "باز کردن ابزار" : "Open tool"}
                            <Arrow className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" aria-hidden />
                          </span>
                        ) : active && !allowed ? (
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 text-ink-soft",
                              isFa ? "font-body text-xs font-bold" : "font-mono text-[10px] font-bold uppercase",
                            )}
                          >
                            {isFa ? itemPolicy.ctaFa || "بایت کلاب" : itemPolicy.ctaEn || "BYTE LAB"}
                          </span>
                        ) : null}
                      </div>
                    </>
                  );

                  return active ? (
                    <Link
                      key={m.id}
                      href={`/tools/${m.slug}`}
                      {...color.data}
                      className="hover-lift group flex h-full flex-col overflow-hidden rounded-base border-2 border-border border-s-4 border-s-[var(--vertical-primary)] bg-secondary-background shadow-shadow transition-colors hover:bg-[var(--vertical-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      {cardBody}
                    </Link>
                  ) : (
                    <Card
                      key={m.id}
                      {...color.data}
                      aria-disabled="true"
                      className="flex h-full flex-col gap-0 overflow-hidden border-s-4 border-s-[var(--vertical-primary)] py-0 opacity-80"
                    >
                      {cardBody}
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}

        {lockedLiveToolsCount > 0 && (
          <Surface variant="raised" className="mt-6 bg-cream p-5 sm:p-6">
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
              <Button asChild variant="mustard" size="sm" className="gap-2 font-body text-xs font-bold">
                <Link href="/club?from=tools">
                  {isFa ? "مقایسه پلن‌های عضویت" : "Compare membership plans"}
                  <Arrow className="size-4" aria-hidden />
                </Link>
              </Button>
            </div>
          </Surface>
        )}
      </PageSection>
    </div>
  );
}

function isAccessAllowed(actual: string, required: ClubTier): boolean {
  const rank: Record<ClubTier, number> = { public: 0, club: 1, pro: 2 };
  return actual in rank && rank[actual as ClubTier] >= rank[required];
}
