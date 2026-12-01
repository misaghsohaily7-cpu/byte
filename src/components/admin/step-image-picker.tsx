"use client";

/**
 * step-image-picker.tsx — Rail E9 Win 4: the per-step image control in the
 * steps wizard. Reuses the existing media infrastructure (PickMediaButton →
 * MediaPicker + /api/admin/media); NO new upload logic. A set image shows a
 * thumbnail with a remove affordance; empty shows a dashed placeholder.
 */
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { PickMediaButton } from "@/components/admin/media-picker";

export function StepImagePicker({
  value,
  onChange,
  onRemove,
}: {
  value: string | null;
  onChange: (url: string) => void;
  onRemove: () => void;
}) {
  return (
    <div className="w-40 shrink-0 space-y-1">
      <p className="font-mono text-[9px] uppercase tracking-wider text-ink-soft">step image · optional</p>
      {value ? (
        <div className="relative overflow-hidden rounded-base border-2 border-border">
          <img src={value} alt="" loading="lazy" decoding="async" className="h-24 w-full object-cover" />
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="remove step image"
            onClick={onRemove}
            className="absolute end-1 top-1 border-brand-deep text-brand-deep hover:bg-brand-deep hover:text-surface"
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        </div>
      ) : (
        <div className="flex h-24 items-center justify-center rounded-base border-2 border-dashed border-line p-1 text-center font-mono text-[9px] uppercase tracking-wider text-ink-soft">
          no image
        </div>
      )}
      <PickMediaButton label={value ? "replace" : "add image"} onPick={(url) => onChange(url)} />
    </div>
  );
}
