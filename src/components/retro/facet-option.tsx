import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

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
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-base border-2 border-border px-3 py-2 text-sm transition-all duration-[var(--dur-key)] focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
        checked
          ? "translate-x-[1px] translate-y-[1px] bg-surface-dim text-ink shadow-none"
          : "bg-secondary-background text-ink-soft shadow-hard-xs hover:bg-surface-dim hover:text-ink active:translate-x-[1px] active:translate-y-[1px] active:shadow-none",
      )}
    >
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={onChange}
        className="sr-only"
      />
      <span
        aria-hidden
        className={cn(
          "flex size-4 shrink-0 items-center justify-center border-2 border-border transition-colors duration-[var(--dur-key)]",
          type === "radio" ? "rounded-full" : "rounded-base",
          checked ? "bg-[var(--vertical-primary)] text-[var(--vertical-text)] shadow-none" : "bg-surface shadow-hard-xs",
        )}
      >
        {checked && (type === "radio" ? <span className="checklist-box-pop size-1.5 rounded-full bg-current" /> : <Check className="checklist-box-pop size-3 stroke-[3]" />)}
      </span>
      <span className="min-w-0 flex-1 leading-5">{label}</span>
      {typeof count === "number" && <span dir="ltr" className="shrink-0 font-mono text-[10px] text-ink-soft">{count}</span>}
    </label>
  );
}
