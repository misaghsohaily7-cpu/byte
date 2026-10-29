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
import { cn } from "@/lib/utils";

export function CharMeter({ value, max }: { value: string; max: number }) {
  const n = value.length;
  const over = n > max;
  const hot = n > max * 0.9;
  return (
    <span
      dir="ltr"
      aria-live="polite"
      className={cn(
        "block font-mono text-[9px] font-bold tracking-wider",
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
    <span dir="rtl" className="ms-1 font-mono text-[9px] font-bold tracking-normal text-brand">
      · REQUIRED / الزامی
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
    let alive = true;
    const t = window.setTimeout(async () => {
      try {
        const q = new URLSearchParams({ slug: value });
        if (excludeId) q.set("excludeId", excludeId);
        const res = await fetch(`${SLUG_ENDPOINT[kind]}?${q.toString()}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { taken?: boolean };
        if (alive) setResult({ key, state: data.taken ? "taken" : "available" });
      } catch {
        if (alive) setResult({ key, state: "idle" }); // checker is best-effort, never alarmist
      }
    }, 400);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [kind, value, excludeId, key]);

  if (state === "idle") return null;
  return (
    <span
      dir="ltr"
      aria-live="polite"
      className={cn(
        "inline-flex items-center border-2 border-ink px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
        state === "available" && "bg-leaf/15 text-leaf-deep",
        state === "taken" && "bg-brand/15 text-brand",
        state === "checking" && "text-ink-soft",
        className,
      )}
    >
      {state === "checking" && "CHECKING…"}
      {state === "available" && "SLUG AVAILABLE ✓"}
      {state === "taken" && "TAKEN ✗"}
    </span>
  );
}
