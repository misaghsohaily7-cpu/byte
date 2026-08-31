"use client";

import { useLanguage } from "@/context/language-context";
import { UI, getVertical, type Product } from "@/data/client";
import { getVerticalColor } from "@/lib/vertical-colors";
import { TagChip } from "@/components/retro/tag-chip";

/**
 * PANTRY product card — display-only commerce (no checkout, no detail
 * page: the card IS the page). Typographic by design: the seed catalog
 * carries no photography, so the ink SKU rail + mono price do the work.
 */
export function ProductCard({ product }: { product: Product }) {
  const { t, isFa } = useLanguage();
  const ui = UI.shop as Record<string, string>;
  const vertical = product.vertical ? getVertical(product.vertical) : undefined;
  const color = getVerticalColor(vertical?.color ?? "mustard");
  const price = (isFa ? product.price_fa : product.price_en) ?? "";

  return (
    <article
      aria-label={isFa ? product.name_fa : product.name_en}
      className="flex flex-col border-2 border-ink bg-surface shadow-hard hover-lift"
    >
      {/* SKU rail — window-panel chrome */}
      <div className="flex items-center justify-between gap-2 border-b-2 border-ink bg-ink px-3 py-2">
        <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-widest text-cream">
          {product.slug.toUpperCase()}.SKU
        </span>
        <span aria-hidden className="flex gap-1">
          <span className="h-2 w-2 bg-brand" />
          <span className="h-2 w-2 bg-mustard" />
          <span className="h-2 w-2 bg-leaf" />
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4">
        {/* world rail */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 border-2 border-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest ${color.chip}`}
          >
            <span aria-hidden className="inline-block h-2 w-2 border border-ink bg-current opacity-40" />
            {vertical ? (isFa ? vertical.name_fa : vertical.name_en) : product.vertical}
          </span>
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            {t(ui, "stock_in")}
          </span>
        </div>

        <h3 className="mt-3 font-display text-lg font-bold leading-snug">
          {isFa ? product.name_fa : product.name_en}
        </h3>
        <p className="mt-2 flex-1 text-sm leading-6 text-ink-soft">
          {isFa ? product.blurb_fa : product.blurb_en}
        </p>

        {product.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {product.tags.map((tag) => (
              <TagChip key={tag} slug={tag} interactive={false} />
            ))}
          </div>
        )}

        {/* price footer */}
        <div className="mt-4 flex items-baseline justify-between gap-2 border-t-2 border-dashed border-line pt-3">
          <span className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
            {t(ui, "price_label")}
          </span>
          <p className="font-mono text-sm font-bold">{price}</p>
        </div>
      </div>
    </article>
  );
}
