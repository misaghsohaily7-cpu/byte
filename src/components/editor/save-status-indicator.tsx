"use client";

/**
 * save-status-indicator.tsx — Rail E6: the editor's continuous save-lifecycle
 * readout (idle · dirty · saving · saved · error). Presentational; the state
 * comes from the pure saveReducer. role="status" + aria-live="polite" so
 * screen readers announce each transition; the error state is clickable and
 * retries the save.
 */
import { AlertTriangle, Check, Circle, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatClock, type SaveStatus } from "@/lib/editor/save-state";

const CONFIG: Record<
  SaveStatus,
  { label: string; className: string; spin?: boolean }
> = {
  idle: { label: "All saved", className: "border-leaf-deep bg-leaf/10 text-leaf-deep" },
  dirty: { label: "Unsaved changes", className: "border-mustard bg-mustard/20 text-crust" },
  saving: { label: "Saving…", className: "border-border bg-surface-dim text-ink", spin: true },
  saved: { label: "Saved ✓", className: "border-leaf-deep bg-leaf/10 text-leaf-deep" },
  error: { label: "Save failed", className: "border-brand bg-brand/10 text-brand-deep" },
};

export function SaveStatusIndicator({
  status,
  lastSavedAt = null,
  error = null,
  onRetry,
  className,
}: {
  status: SaveStatus;
  /** epoch ms — shown as "All saved · 14:03" (idle only) */
  lastSavedAt?: number | null;
  error?: string | null;
  /** error-state click → retry the save (recovery path) */
  onRetry?: () => void;
  className?: string;
}) {
  const c = CONFIG[status];
  const Icon = status === "error" ? AlertTriangle : status === "saved" ? Check : status === "saving" ? LoaderCircle : Circle;
  const clickable = status === "error" && onRetry;

  const body = (
    <>
      <Icon className={cn("h-3.5 w-3.5", c.spin && "animate-spin")} aria-hidden />
      {c.label}
      {status === "idle" && lastSavedAt !== null && (
        <span className="text-ink-soft">· {formatClock(lastSavedAt)}</span>
      )}
      {status === "error" && onRetry && (
        <span className="underline underline-offset-2">retry</span>
      )}
    </>
  );

  const base = cn(
    "inline-flex items-center gap-1.5 border-2 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest",
    c.className,
    className,
  );

  if (clickable) {
    return (
      <button
        type="button"
        role="status"
        aria-live="polite"
        title={error ?? "Save failed — click to retry"}
        onClick={onRetry}
        className={cn(base, "pressable-sm")}
      >
        {body}
      </button>
    );
  }
  return (
    <span role="status" aria-live="polite" title={status === "error" ? error ?? undefined : undefined} className={base}>
      {body}
    </span>
  );
}
