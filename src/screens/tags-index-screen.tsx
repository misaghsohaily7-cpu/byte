"use client";

/**
 * /tags — the tag registry index (R6 STEP C). The mobile menu sheet links
 * TAGS here, so the index finally exists (before, only /tags/:slug did and
 * the bare /tags path was a 404). One wrapped grid of the registry's tags
 * as interactive chips with live usage counters (recipes + notes + pantry),
 * language-toggle aware like every other screen.
 */

import { useLanguage } from "@/context/language-context";
import { UI, useContent } from "@/data/client";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { TagChip } from "@/components/retro/tag-chip";

export function TagsIndexScreen() {
  const { getTags, getTaggables } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.tags as Record<string, string>;
  const header = UI.header as Record<string, string>;
  const tags = getTags();

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: t(header, "tags") }]} />

      {/* terminal hero */}
      <div className="border-b-2 border-ink bg-cream px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <p className="font-pixel text-[9px] tracking-widest text-ink-soft">
            {ui.kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {t(header, "tags")}
          </h1>
          <p className="mt-3 max-w-[52ch] font-mono text-xs leading-6 text-ink-soft">
            {isFa
              ? "هر برچسب یک پرونده است — یکی را باز کن."
              : "EVERY TAG IS A FILE — OPEN ONE."}
          </p>
          <p className="mt-4 inline-block border border-ink bg-surface px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
            {tags.length} {isFa ? "برچسب ثبت‌شده" : "TAGS ON FILE"}
          </p>
        </div>
      </div>

      {/* the registry grid */}
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <ul className="flex flex-wrap items-start gap-x-3 gap-y-4">
          {tags.map((tag) => {
            const g = getTaggables(tag.slug);
            const count = g.recipes.length + g.articles.length + g.products.length;
            return (
              <li key={tag.slug} className="flex items-center gap-1.5">
                <TagChip slug={tag.slug} interactive className="!text-xs" />
                <span
                  dir="ltr"
                  className="border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] font-bold leading-5 text-ink-soft"
                >
                  ×{String(count).padStart(2, "0")}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
