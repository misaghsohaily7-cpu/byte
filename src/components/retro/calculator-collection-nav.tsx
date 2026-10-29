import Link from "next/link";
import { getCalculator, getCalculatorCollection } from "@/lib/tools/calculator-registry";
import type { CalculatorDefinition } from "@/lib/tools/calculator-registry";
import { cn } from "@/lib/utils";

const LABELS = {
  dough: { fa: "نان و خمیر", en: "Bread & dough" },
  coffee: { fa: "دستیار دم‌آوری", en: "Brew assistant" },
  "recipe-math": { fa: "مقدار و تغذیهٔ رسپی", en: "Recipe quantities & nutrition" },
} as const;

export function CalculatorCollectionNav({ def, isFa }: { def: CalculatorDefinition; isFa: boolean }) {
  const collection = getCalculatorCollection(def);
  if (!collection) return null;
  const label = LABELS[collection.key];
  return (
    <nav aria-label={isFa ? label.fa : label.en} dir={isFa ? "rtl" : "ltr"} className="mb-5 flex max-w-full gap-2 overflow-x-auto pb-2">
      {collection.slugs.map((slug) => {
        const tool = getCalculator(slug);
        if (!tool || tool.status !== "live") return null;
        const active = slug === def.slug;
        return <Link key={slug} href={`/tools/${slug}`} aria-current={active ? "page" : undefined} className={cn("pressable-sm min-h-10 shrink-0 border-2 border-ink px-3 py-2 text-sm font-bold shadow-hard-xs", active ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)]" : "bg-surface hover:bg-mustard")}>{isFa ? tool.nameFa : tool.nameEn}</Link>;
      })}
    </nav>
  );
}
