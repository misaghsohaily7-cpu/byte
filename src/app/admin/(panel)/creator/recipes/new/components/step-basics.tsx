"use client";

import { Camera } from "lucide-react";
import { PickMediaButton } from "@/components/admin/media-picker";
import { SecondaryVerticalPicker } from "@/components/recipe/secondary-vertical-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import type { WizardState } from "@/lib/creator-wizard";

/**
 * StepBasics (I5) — photo + bilingual name + category + optional description.
 * Big, friendly, touch-sized.
 */
export function StepBasics({
  basics,
  verticals,
  onChange,
}: {
  basics: WizardState["basics"];
  verticals: { id: string; nameFa: string; nameEn: string }[];
  onChange: (patch: Partial<WizardState["basics"]>) => void;
}) {
  return (
    <div className="space-y-5">
      {/* photo */}
      <div className="space-y-2">
        <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Photo of your dish *
        </p>
        {basics.photo ? (
          <div className="relative">
            <img
              src={basics.photo}
              alt=""
              className="h-56 w-full rounded-base border-2 border-border object-cover shadow-shadow"
            />
            <Button
              type="button"
              size="xs"
              variant="neutral"
              onClick={() => onChange({ photo: null })}
              className="absolute end-2 top-2"
            >
              remove
            </Button>
          </div>
        ) : (
          <div className="flex h-56 flex-col items-center justify-center gap-2 rounded-base border-2 border-dashed border-border bg-surface-dim text-center">
            <Camera className="size-8 text-ink-soft" aria-hidden />
            <span className="font-mono text-xs text-ink-soft">Click to add a photo</span>
            <PickMediaButton label="add photo" onPick={(url) => onChange({ photo: url })} />
          </div>
        )}
      </div>

      <SecondaryVerticalPicker verticals={verticals} primary={basics.vertical} value={basics.secondaryVerticalIds ?? []} onChange={(value) => onChange({ secondaryVerticalIds: value })} />
      <label className="block space-y-1.5">
        <span className="text-sm font-bold">تعداد سروینگ / Servings</span>
        <Input type="number" min={1} max={9999} step={1} required value={basics.servings ?? 4} onChange={(event) => onChange({ servings: Number(event.target.value) })} />
      </label>
      <label className="block space-y-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Recipe name (English) *
        </span>
        <Input
          value={basics.titleEn}
          onChange={(e) => onChange({ titleEn: e.target.value })}
          dir="ltr"
          placeholder="Nan Barbari"
          className="h-12 border-2 border-border bg-cream font-mono text-base"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          نام دستور (فارسی) *
        </span>
        <Input
          value={basics.titleFa}
          onChange={(e) => onChange({ titleFa: e.target.value })}
          dir="rtl"
          placeholder="نان بربری"
          className="h-12 border-2 border-border bg-cream text-right text-base"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Category *
        </span>
        <NativeSelect
          value={basics.vertical}
          onChange={(e) => onChange({ vertical: e.target.value })}
          aria-label="Category"
          className="h-12 w-full bg-cream px-3 font-mono text-sm"
        >
          <option value="">Pick a category…</option>
          {verticals.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nameEn} — {v.nameFa}
            </option>
          ))}
        </NativeSelect>
      </label>

      <label className="block space-y-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Short description (optional)
        </span>
        <Textarea
          value={basics.description}
          onChange={(e) => onChange({ description: e.target.value })}
          rows={3}
          maxLength={2000}
          className="border-2 border-border bg-cream text-sm"
        />
      </label>
    </div>
  );
}
