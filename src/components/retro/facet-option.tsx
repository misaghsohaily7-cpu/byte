import type { ReactNode } from "react";

type FacetOptionProps = {
  label: ReactNode;
  checked: boolean;
  onChange: () => void;
  type?: "checkbox" | "radio";
  name?: string;
  count?: number;
};

/** A compact, keyboard-operable choice used by directory filter sidebars. */
export function FacetOption({
  label,
  checked,
  onChange,
  type = "checkbox",
  name,
  count,
}: FacetOptionProps) {
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-2 border px-3 py-2 text-sm transition-colors ${checked ? "border-ink bg-surface-dim text-ink" : "border-line bg-surface text-ink-soft hover:bg-surface-dim hover:text-ink"}`}>
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="size-4 shrink-0 cursor-pointer accent-[var(--vertical-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--vertical-primary)] focus-visible:ring-offset-2"
      />
      <span className="min-w-0 flex-1 leading-5">{label}</span>
      {typeof count === "number" && <span dir="ltr" className="shrink-0 font-mono text-[10px] text-ink-soft">{count}</span>}
    </label>
  );
}
