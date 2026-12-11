"use client";

/**
 * D2 — shared admin FIELD AFFORDANCES. Presentational + one tiny
 * debounced checker; ZERO entity state, no save-flow changes:
 *
 *  - CharMeter: live "n / MAX" mono counter under capped text fields.
 *    Amber-free rule (BYTE palette): >90% turns brand-red; over-max also
 *    blocks the SAVE client-side via overCap() — a courtesy gate, the
 *    server zod schema stays THE boundary.
 *  - RequiredMark: "· REQUIRED / الزامی" mono suffix on labels the
 *    server schema requires (min-1/min-2 fields).
 *  - SlugChip: debounced availability check against the EXISTING
 *    /api/admin/{kind}/slug-check endpoint (excludeId = self on edit
 *    pages; the new-item forms keep their own proven flow).
 *
 * Caps mirror the live edit-schema numbers 1:1 — if a server cap moves,
 * move the map next to the field, the meter follows.
 */

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function CharMeter({ value, max }: { value: string; max: number }) {
  const n = value.length;
  const over = n > max;
  const hot = n > max * 0.9;
  return (
    <span
      dir="ltr"
      data-number-locale="latin"
      aria-live="polite"
      className={cn(
        "block font-mono text-[9px] font-bold tabular-nums tracking-wider",
        over ? "text-brand" : hot ? "text-crust" : "text-ink-soft",
      )}
    >
      {n} / {max}
      {over && " — OVER LIMIT / بیش از حد"}
    </span>
  );
}

/** True when ANY listed field exceeds its cap — the client-side save block. */
export function overCap(entries: Array<{ value: string; max: number }>): boolean {
  return entries.some((e) => e.value.length > e.max);
}

/** Bilingual hint used with the save block (kept identical everywhere). */
export const CHAR_OVERFLOW_HINT =
  "کاراکتر بیش از حد مجاز — فیلدهای قرمز را کوتاه کنید / Character limit exceeded — shorten the red fields.";

export function RequiredMark() {
  return (
    <span
      dir="ltr"
      className="ms-2 inline-flex items-center rounded-base border border-brand-deep/40 bg-brand/10 px-1.5 py-0.5 align-middle font-mono text-[9px] font-bold tracking-normal text-brand-deep"
    >
      REQUIRED / الزامی
    </span>
  );
}

type ChipState = "idle" | "checking" | "available" | "taken";

const SLUG_ENDPOINT: Record<"recipes" | "articles" | "products", string> = {
  recipes: "/api/admin/recipes/slug-check",
  articles: "/api/admin/articles/slug-check",
  products: "/api/admin/products/slug-check",
};

/**
 * Debounced "SLUG AVAILABLE ✓ / TAKEN ✗" chip. `excludeId` keeps an edit
 * page from colliding with its OWN slug. Silent until a slug exists.
 */
export function SlugChip({
  kind,
  slug,
  excludeId,
  className,
}: {
  kind: "recipes" | "articles" | "products";
  slug: string;
  excludeId?: string;
  className?: string;
}) {
  const [result, setResult] = useState<{ key: string; state: ChipState } | null>(null);
  const value = slug.trim();
  const key = `${kind}:${excludeId ?? ""}:${value}`;
  const state: ChipState = !value ? "idle" : result?.key === key ? result.state : "checking";

  useEffect(() => {
    if (!value) return;
    let controller: AbortController | null = null;
    const t = window.setTimeout(async () => {
      controller = new AbortController();
      try {
        const q = new URLSearchParams({ slug: value });
        if (excludeId) q.set("excludeId", excludeId);
        const res = await fetch(`${SLUG_ENDPOINT[kind]}?${q.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { taken?: boolean };
        if (!controller.signal.aborted) setResult({ key, state: data.taken ? "taken" : "available" });
      } catch {
        if (!controller?.signal.aborted) setResult({ key, state: "idle" }); // checker is best-effort, never alarmist
      }
    }, 400);
    return () => {
      window.clearTimeout(t);
      controller?.abort();
    };
  }, [kind, value, excludeId, key]);

  if (state === "idle") return null;
  return (
    <Badge
      dir="ltr"
      data-number-locale="latin"
      aria-live="polite"
      size="xs"
      variant={state === "available" ? "success" : state === "taken" ? "brand" : "muted"}
      className={className}
    >
      {state === "checking" && "CHECKING…"}
      {state === "available" && "SLUG AVAILABLE ✓"}
      {state === "taken" && "TAKEN ✗"}
    </Badge>
  );
}
