import { cn } from "@/lib/utils";
import { creatorRecipeStatus, type CreatorStatus } from "@/lib/influencer-access";
import { Badge } from "@/components/ui/badge";

/**
 * CreatorStatusBadge (I2) — the plain-language status chip the creator sees.
 * Status is DERIVED (published + approvalStatus), never a new enum.
 */
const STYLE: Record<CreatorStatus, { label: string; variant: "neutral" | "mustard" | "success" | "brand" }> = {
  draft: { label: "Draft", variant: "neutral" },
  awaiting_approval: { label: "Awaiting approval", variant: "mustard" },
  published: { label: "Published", variant: "success" },
  rejected: { label: "Rejected", variant: "brand" },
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
    <Badge
      variant={s.variant}
      className={cn(
        "text-[9px]",
        className,
      )}
    >
      {s.label}
    </Badge>
  );
}
