"use client";

/**
 * hydration-calc.tsx — the LIVE version of the hydration calculation UI
 * (split from bread-builder.tsx, Rail 11): the live summary panel and the
 * grams receipt preview, computed by computeBreadTotals() from
 * @/lib/bread-math (the hydration/baker-% math single source — the
 * computation itself was ALREADY extracted there; tell it a rate changed
 * and this file just renders). Presentational: `totals` and the
 * flour-sum verdict are props.
 *
 * Stepperus: the AddDialog (new-variation modal) also lives here because
 * the shell's empty state and the toolbar both render it.
 */
import { LoaderCircle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { cn } from "@/lib/utils";
import type { BreadTotals } from "@/lib/bread-math";

export function LiveSummaryPanel({
  totals,
  flourSumOk,
}: {
  /** the computeBreadTotals result (comes from @/lib/bread-math) */
  totals: BreadTotals;
  flourSumOk: boolean;
}) {
  return (
    <div className="space-y-2 rounded-base border-2 border-border bg-ink p-4 text-cream shadow-hard" data-number-locale="latin">
      <h3 className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cream/60">live summary</h3>
      {/* D2 — the panel's contract, stated where the eye lands */}
      <p dir="rtl" className="font-mono text-[9px] uppercase tracking-wider text-cream/50">
        RECOMPUTES ON EVERY KEYSTROKE / محاسبه زنده
      </p>
      <div className="grid grid-cols-2 gap-2">
        {([
          ["flour Σ", `${totals.flourPct.toFixed(1)}%`, flourSumOk],
          ["hydration (water)", `${totals.waterHydrationPct.toFixed(1)}%`, true],
          ["hydration (total)", `${totals.totalHydrationPct.toFixed(1)}%`, true],
          ["salt", `${totals.saltPct.toFixed(2)}%`, totals.saltPct <= 3],
          ["dough Σ%", `${totals.totalDoughPct.toFixed(0)}%`, true],
          ["per piece", totals.perPieceG !== null ? `${totals.perPieceG.toFixed(0)}g` : "—", true],
        ] as const).map(([label, value, ok]) => (
          <div key={label} className={cn("rounded-base border p-2", ok ? "border-cream/25" : "border-brand")}>
            <p className="font-mono text-[9px] uppercase tracking-wider text-cream/50">{label}</p>
            <p className="font-mono text-lg font-bold leading-tight">{value}</p>
          </div>
        ))}
      </div>
      <div className="rounded-base border border-cream/25 p-2">
        <p className="font-mono text-[9px] uppercase tracking-wider text-cream/50">total dough</p>
        <p className="font-mono text-2xl font-bold">{totals.totalDoughG > 0 ? `${totals.totalDoughG.toFixed(0)} g` : "—"}</p>
        <p className="font-mono text-[9px] text-cream/50">
          total flour {totals.totalFlourG > 0 ? `${totals.totalFlourG.toFixed(0)} g` : "—"}
        </p>
      </div>
    </div>
  );
}

export function ReceiptPreview({
  totals,
}: {
  totals: BreadTotals;
}) {
  return (
    <Surface variant="raised" className="p-4" data-number-locale="latin">
      <h3 className="mb-2 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">receipt preview (grams)</h3>
      <ul className="max-h-64 space-y-1 overflow-y-auto font-mono text-xs">
        {totals.receipt.map((r) => (
          <li key={r.nameEn} className="flex items-center justify-between gap-2 border-b border-line pb-1">
            <span dir="rtl" className="min-w-0 flex-1 truncate">{r.nameFa}</span>
            <span className="shrink-0 text-ink-soft">{r.pct.toFixed(1)}%</span>
            <span className="w-16 shrink-0 text-right font-bold">{r.grams > 0 ? r.grams.toFixed(0) : "—"}</span>
          </li>
        ))}
        {totals.prefermentReceipt.map((p) => (
          <li key={p.labelEn} className="flex items-center justify-between gap-2 border-b border-dashed border-line pb-1 text-crust">
            <span dir="rtl" className="min-w-0 flex-1 truncate">{p.labelFa} ↺</span>
            <span className="w-16 shrink-0 text-right font-bold">{p.grams > 0 ? p.grams.toFixed(0) : "—"}</span>
          </li>
        ))}
        {totals.receipt.length === 0 && (
          <li className="text-ink-soft">no rows yet</li>
        )}
      </ul>
      <p className="mt-2 font-mono text-[9px] leading-relaxed text-ink-soft">
        Water-content factors come from the registry and apply only to LIQUIDS; they do not change calories or ingredient values.
      </p>
    </Surface>
  );
}

export function AddDialog({
  open,
  onOpenChange,
  name,
  onNameChange,
  busy,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  name: { fa: string; en: string };
  onNameChange: (next: { fa: string; en: string }) => void;
  busy: boolean;
  onAdd: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-sm surface-raised" dir="ltr">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-mono text-sm font-bold uppercase tracking-widest">New variation</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 font-mono text-xs">
              <Input dir="rtl" value={name.fa} onChange={(e) => onNameChange({ ...name, fa: e.target.value })} placeholder="نام فارسی" className="h-9 border-2 border-border bg-cream text-right" />
              <Input value={name.en} onChange={(e) => onNameChange({ ...name, en: e.target.value })} placeholder="English name" className="h-9 border-2 border-border bg-cream font-mono" />
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="border-2 border-border bg-surface font-mono text-xs uppercase">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onAdd();
            }}
            disabled={busy || (!name.fa.trim() && !name.en.trim())}
            className="border-2 border-border bg-brand font-mono text-xs uppercase text-surface"
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : "Add draft variation"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
