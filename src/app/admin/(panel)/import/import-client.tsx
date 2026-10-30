"use client";

import { useCallback, useRef, useState } from "react";
import { CheckCircle2, FileJson, LoaderCircle, TriangleAlert, Upload, XCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

/**
 * IMPORT JSON (R4c-2) — upload zones for recipes/articles/products (+tags/
 * ingredients). Shape = the JSON-era seed-content contract (owner's AI
 * pipeline contract; the seed itself was retired in Rail 6).
 * Flow: pick file → DRY-RUN preview (per-entity summary «N آماده · M خطا» +
 * per-row errors) → CONFIRM → «X ایجاد شد · Y رد شد». Slug conflicts skip.
 */

type ImportType = "recipes" | "articles" | "products" | "tags" | "ingredients";

type RowResult = { index: number; key: string; ok: boolean; error?: string };
type CommitSummary = { created: number; updated?: number; skipped: number; failed: number };

const ZONES: { type: ImportType; label: string; hint: string }[] = [
  { type: "recipes", label: "Recipes", hint: "JSON-era seed shape — full variations + formula" },
  { type: "articles", label: "Articles", hint: "bodies: string[] or blocks" },
  { type: "products", label: "Products", hint: "storefront items" },
  { type: "tags", label: "Tags", hint: "optional — registry rows" },
  { type: "ingredients", label: "Ingredients", hint: "optional — registry rows" },
];

export function ImportClient() {
  const { toast } = useToast();
  const [type, setType] = useState<ImportType>("recipes");
  const [rows, setRows] = useState<unknown[] | null>(null);
  const [filename, setFilename] = useState("");
  const [results, setResults] = useState<RowResult[] | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const [previewPageSize, setPreviewPageSize] = useState(10);
  const [summary, setSummary] = useState<CommitSummary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const ready = results?.filter((r) => r.ok).length ?? 0;
  const errors = results?.filter((r) => !r.ok).length ?? 0;
  const readyFa = toFaDigits(ready);
  const errorsFa = toFaDigits(errors);

  const parseFile = useCallback(async (file: File) => {
    setResults(null);
    setPreviewPage(1);
    setSummary(null);
    setFilename(file.name);
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const arr = Array.isArray(json) ? json : [json];
      if (arr.length === 0) throw new Error("empty");
      if (arr.length > 200) throw new Error("max 200 rows per file");
      setRows(arr);
    } catch {
      toast({ title: "JSON parse failed", description: `${file.name} is not a valid JSON array`, variant: "destructive" });
      setRows(null);
    }
  }, [toast]);

  async function dryRun() {
    if (!rows) return;
    setBusy("dry");
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, mode: "dry-run", rows }),
      });
      const data = (await res.json()) as { results?: RowResult[] };
      if (res.ok && data.results) {
        setResults(data.results);
      } else {
        toast({ title: "Dry-run failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  async function commit() {
    if (!rows) return;
    setBusy("commit");
    try {
      const res = await fetch("/api/admin/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, mode: "commit", rows }),
      });
      const data = (await res.json()) as CommitSummary;
      if (res.ok) {
        setSummary(data);
        setResults(null);
        setRows(null);
        setFilename("");
        toast({
          title: `${toFaDigits(data.created)} ایجاد شد · ${toFaDigits(data.updated ?? 0)} اصلاح شد · ${toFaDigits(data.skipped)} رد شد${data.failed ? ` · ${toFaDigits(data.failed)} خطا` : ""}`,
        });
      } else {
        toast({ title: "Import failed", variant: "destructive" });
      }
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4" dir="ltr">
      <div>
        <h1 className="font-mono text-xl font-bold uppercase tracking-widest">Import JSON</h1>
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink-soft">
          local AI pipeline → site · shape = the JSON-era seed contract · slug conflicts skip
        </p>
      </div>

      {/* type selector */}
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Import type">
        {ZONES.map((z) => (
          <button
            key={z.type}
            type="button"
            role="tab"
            aria-selected={type === z.type}
            onClick={() => {
              setType(z.type);
              setRows(null);
              setResults(null);
              setPreviewPage(1);
              setSummary(null);
              setFilename("");
            }}
            className={cn(
              "pressable-sm min-h-[38px] border-2 px-3 font-mono text-[10px] font-bold uppercase tracking-widest",
              type === z.type ? "border-ink bg-ink text-cream" : "border-line bg-surface text-ink-soft hover:border-ink hover:text-ink",
            )}
          >
            {z.label}
          </button>
        ))}
      </div>

      {/* drop zone */}
      <div className="surface-raised border-dashed p-6 text-center">
        <FileJson className="mx-auto mb-2 h-7 w-7 text-ink-soft" aria-hidden />
        <p className="font-mono text-xs text-ink-soft">
          {ZONES.find((z) => z.type === type)?.hint} · max 200 rows
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          aria-label={`upload ${type} json`}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void parseFile(f);
          }}
        />
        <Button
          onClick={() => fileRef.current?.click()}
          className="mt-3 min-h-[38px] border-2 border-ink bg-ink font-mono text-[10px] font-bold uppercase tracking-widest text-cream shadow-hard-sm"
        >
          <Upload className="mr-1 inline h-3.5 w-3.5" /> Choose JSON file
        </Button>
        {filename && (
          <p className="mt-2 font-mono text-[10px] text-leaf-deep">
            loaded: {filename} ({toFaDigits(rows?.length ?? 0)} rows)
          </p>
        )}
      </div>

      {/* dry-run trigger */}
      {rows && !results && !summary && (
        <Button
          onClick={() => void dryRun()}
          disabled={busy === "dry"}
          className="min-h-[40px] w-full border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase tracking-widest text-surface shadow-hard hover:bg-brand-deep"
        >
          {busy === "dry" ? <LoaderCircle className="mr-1 inline h-4 w-4 animate-spin" aria-hidden /> : <CheckCircle2 className="mr-1 inline h-4 w-4" aria-hidden />}
          Validate (dry-run)
        </Button>
      )}

      {/* preview with per-entity summary header */}
      {results && (
        <div className="space-y-3 surface-raised">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink px-4 py-3">
            <p dir="rtl" className="font-mono text-sm font-bold">
              <span className="text-leaf-deep">{readyFa} آماده</span>
              <span className="mx-1 text-ink-soft">·</span>
              <span className={cn(errors > 0 ? "text-brand-deep" : "text-ink-soft")}>{errorsFa} خطا</span>
            </p>
            <span className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
              {type} · {filename}
            </span>
          </div>
          <AdminListPagination page={previewPage} pageSize={previewPageSize} total={results.length} onPageChange={setPreviewPage} onPageSizeChange={(size) => { setPreviewPage(1); setPreviewPageSize(size); }} />
          <ul className="divide-y divide-line">
            {sliceAdminPage(results, previewPage, previewPageSize).map((r) => (
              <li key={r.index} className="flex items-start gap-2 px-4 py-2">
                {r.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-leaf-deep" aria-hidden />
                ) : (
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" aria-hidden />
                )}
                <span className="w-24 shrink-0 truncate font-mono text-xs font-bold">{r.key}</span>
                <span className={cn("flex-1 font-mono text-[11px]", r.ok ? "text-ink-soft" : "text-brand-deep")}>
                  {r.ok ? (r.error ?? "ready") : r.error}
                </span>
              </li>
            ))}
          </ul>
          <AdminListPagination page={previewPage} pageSize={previewPageSize} total={results.length} onPageChange={setPreviewPage} onPageSizeChange={(size) => { setPreviewPage(1); setPreviewPageSize(size); }} />
          <div className="flex flex-wrap gap-2 border-t-2 border-ink p-3">
            <Button
              onClick={() => void commit()}
              disabled={busy === "commit" || ready === 0}
              className="min-h-[40px] flex-1 border-2 border-ink bg-brand-deep font-mono text-[11px] font-bold uppercase tracking-widest text-surface shadow-hard-sm hover:bg-brand-deep"
            >
              {busy === "commit" ? <LoaderCircle className="mr-1 inline h-4 w-4 animate-spin" aria-hidden /> : <Upload className="mr-1 inline h-4 w-4" aria-hidden />}
              Confirm import ({ready} ready)
            </Button>
            <Button variant="outline" onClick={() => { setResults(null); setRows(null); setFilename(""); }} className="min-h-[40px] surface-raised-sm font-mono text-[11px] uppercase">
              Cancel
            </Button>
          </div>
          {errors > 0 && (
            <p className="flex items-center gap-1.5 border-t-2 border-line px-4 py-2 font-mono text-[10px] text-crust">
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
              error rows are IGNORED — only the ready rows insert.
            </p>
          )}
        </div>
      )}

      {/* commit result */}
      {summary && (
        <div className="flex items-center gap-3 border-2 border-leaf-deep bg-leaf/10 p-4 shadow-hard">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-leaf-deep" aria-hidden />
          <p dir="rtl" className="font-mono text-sm font-bold text-leaf-deep">
            {toFaDigits(summary.created)} ایجاد شد · {toFaDigits(summary.updated ?? 0)} اصلاح شد · {toFaDigits(summary.skipped)} رد شد
            {summary.failed ? ` · ${toFaDigits(summary.failed)} خطا` : ""}
          </p>
        </div>
      )}
    </div>
  );
}

function toFaDigits(n: number): string {
  return String(n).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}
