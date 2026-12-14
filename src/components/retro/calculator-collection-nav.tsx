import Link from "next/link";
import { getCalculator, getCalculatorCollection } from "@/lib/tools/calculator-registry";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LABELS = {
  dough: { fa: "نان و خمیر", en: "Bread & dough" },
  coffee: { fa: "دستیار دم‌آوری", en: "Brew assistant" },
  "recipe-math": { fa: "مقدار و تغذیهٔ دستور", en: "Recipe quantities & nutrition" },
} as const;

export function CalculatorCollectionNav({ def, isFa }: { def: CalculatorDefinition; isFa: boolean }) {
  const collection = getCalculatorCollection(def);
  if (!collection) return null;
  const label = LABELS[collection.key];
  return (
    <nav
      aria-label={isFa ? label.fa : label.en}
      dir={isFa ? "rtl" : "ltr"}
      className="mb-5 flex max-w-full flex-wrap items-center gap-2 rounded-base border-2 border-border bg-secondary-background p-2 shadow-shadow sm:inline-flex"
    >
      {collection.slugs.map((slug) => {
        const tool = getCalculator(slug);
        if (!tool || tool.status !== "live") return null;
        const active = slug === def.slug;
        return (
          <Button
            key={slug}
            asChild
            size="sm"
            variant={active ? "mustard" : "ghost"}
            className={cn(
              "min-h-11 shrink-0 font-body text-sm font-bold normal-case tracking-normal sm:min-h-9",
              active
                ? "border-border shadow-none"
                : "border-transparent text-foreground hover:border-border hover:bg-surface-dim",
            )}
          >
            <Link href={`/tools/${slug}`} aria-current={active ? "page" : undefined}>
              {isFa ? tool.nameFa : tool.nameEn}
            </Link>
          </Button>
        );
      })}
    </nav>
  );
}
