import { cn } from "@/lib/utils";
import { creatorRecipeStatus, type CreatorStatus } from "@/lib/influencer-access";

/**
 * CreatorStatusBadge (I2) — the plain-language status chip the creator sees.
 * Status is DERIVED (published + approvalStatus), never a new enum.
 */
const STYLE: Record<CreatorStatus, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "border-line bg-surface-dim text-ink-soft" },
  awaiting_approval: { label: "Awaiting approval", cls: "border-mustard bg-mustard/20 text-crust" },
  published: { label: "Published", cls: "border-leaf-deep bg-leaf/15 text-leaf-deep" },
  rejected: { label: "Rejected", cls: "border-brand-deep bg-brand/15 text-brand-deep" },
};

export function CreatorStatusBadge({
  recipe,
  className,
}: {
  recipe: { published: boolean; approvalStatus: string };
  className?: string;
}) {
  const status = creatorRecipeStatus(recipe);
  const s = STYLE[status];
  return (
    <span
      className={cn(
        "inline-block shrink-0 border-2 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest",
        s.cls,
        className,
      )}
    >
      {s.label}
    </span>
  );
}
