"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Droplets,
  Flame,
  FlaskConical,
  Layers,
  Pizza,
  Scale,
  Snowflake,
  Thermometer,
  Timer,
  Users,
  Wheat,
  Wrench,
} from "lucide-react";
import { useLanguage } from "@/context/language-context";
import { UI } from "@/data/client";
import { CALCULATORS, type CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { getVerticalColor } from "@/lib/vertical-colors";
import { cn } from "@/lib/utils";

const MAX_CARDS_DEFAULT = 6;

const TOOL_ICONS = {
  pizza: Pizza,
  wheat: Wheat,
  droplets: Droplets,
  scale: Scale,
  layers: Layers,
  calculator: Calculator,
  thermometer: Thermometer,
  snowflake: Snowflake,
  nutrition: Flame,
  servings: Users,
  timer: Timer,
  syrup: FlaskConical,
} as const;

function uniqueInOrder(...groups: Array<readonly string[] | undefined>): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const group of groups) {
    for (const value of group ?? []) {
      const slug = value.trim();
      if (slug && !seen.has(slug)) {
        seen.add(slug);
        ordered.push(slug);
      }
    }
  }
  return ordered;
}

export interface RelatedToolsSectionProps {
  /** Primary ordered calculator slugs */
  toolSlugs?: readonly string[];
  /** Optional fallback slugs merged after primary picks (e.g. family tools after variation picks) */
  fallbackToolSlugs?: readonly string[];
  /** Section background tone */
  surface?: "cream" | "surface";
  /** Maximum cards rendered before linking to /tools */
  maxCards?: number;
}

/**
 * Shared public section displaying live BYTE calculators linked from the
 * admin panel to any recipe, variation, article, or product page.
 */
export function RelatedToolsSection({
  toolSlugs,
  fallbackToolSlugs,
  surface = "cream",
  maxCards = MAX_CARDS_DEFAULT,
}: RelatedToolsSectionProps) {
  const { isFa, t } = useLanguage();
  const Arrow = isFa ? ArrowLeft : ArrowRight;
  const copy = UI.related_tools;

  const tools = uniqueInOrder(toolSlugs, fallbackToolSlugs)
    .map((slug) => CALCULATORS.find((tool) => tool.slug === slug && tool.status === "live"))
    .filter((tool): tool is CalculatorDefinition => Boolean(tool));

  if (tools.length === 0) return null;

  const visibleTools = tools.slice(0, maxCards);
  const title = t(copy, "title");

  return (
    <section
      aria-label={title}
      className={cn(
        "border-t-2 border-border",
        surface === "surface" ? "bg-surface" : "bg-cream",
      )}
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-line pb-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.22em] text-brand-deep">
              {t(copy, "kicker")}
            </p>
            <h2 className="mt-1 font-display text-xl font-bold sm:text-2xl">{title}</h2>
          </div>
          {tools.length > maxCards && (
            <Link
              href="/tools"
              className="inline-flex min-h-9 items-center gap-1.5 font-mono text-xs font-bold text-ink-soft transition-colors hover:text-brand-deep"
            >
              {t(copy, "view_all")}
              <Arrow className="size-3.5" aria-hidden />
            </Link>
          )}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTools.map((tool) => {
            const Icon = TOOL_ICONS[tool.icon] ?? Wrench;
            const palette = getVerticalColor(tool.vertical);
            return (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="hover-lift group flex min-h-36 flex-col justify-between rounded-base border-2 border-border bg-secondary-background p-4 shadow-shadow transition-colors hover:bg-surface-dim focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <div>
                  <span className="flex items-center justify-between gap-3">
                    <span
                      {...palette.data}
                      className={cn(
                        "inline-flex size-9 items-center justify-center rounded-base border-2 border-border",
                        palette.chip,
                      )}
                    >
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <Arrow
                      className="size-4 text-ink-soft transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                  <h3 className="mt-3 font-display text-lg font-bold leading-snug text-ink">
                    {isFa ? tool.nameFa : tool.nameEn}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-ink-soft">
                    {isFa ? tool.descFa : tool.descEn}
                  </p>
                </div>

                <span className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-brand-deep">
                  {t(copy, "open_tool")}
                  <Arrow className="size-3" aria-hidden />
                </span>
              </Link>
            );
          })}
        </div>

        {tools.length > maxCards && (
          <div className="mt-5 flex justify-end">
            <Link
              href="/tools"
              className="pressable-sm inline-flex min-h-10 items-center gap-2 rounded-base border-2 border-border bg-secondary-background px-3 font-mono text-xs font-bold shadow-hard-xs hover:bg-mustard hover:text-ink-on-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {t(copy, "view_all")}
              <Arrow className="size-3.5" aria-hidden />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
