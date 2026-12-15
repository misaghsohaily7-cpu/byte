"use client";

import { Languages } from "lucide-react";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { cn } from "@/lib/utils";

export function PanelLangToggle({
  tone = "dark",
  className,
}: {
  tone?: "dark" | "light";
  className?: string;
}) {
  const { isFa, toggle } = useAdminLang();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isFa ? "Switch panel language to English" : "تغییر زبان پنل به فارسی"}
      title={isFa ? "English" : "فارسی"}
      className={cn(
        "inline-flex min-h-[34px] items-center gap-1.5 rounded-base border-2 px-2.5 py-1 font-mono text-[11px] font-bold transition-colors",
        tone === "dark"
          ? "border-cream/35 bg-ink text-cream hover:border-mustard hover:bg-mustard hover:text-ink-on-accent"
          : "border-border bg-surface text-ink hover:border-border hover:bg-mustard hover:text-ink-on-accent",
        className,
      )}
    >
      <Languages className="size-3.5 shrink-0" aria-hidden />
      <span>{isFa ? "EN" : "فا"}</span>
    </button>
  );
}
