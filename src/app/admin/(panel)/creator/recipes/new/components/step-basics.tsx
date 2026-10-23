"use client";

import { PickMediaButton } from "@/components/admin/media-picker";
import { SecondaryVerticalPicker } from "@/components/recipe/secondary-vertical-picker";
import { Input } from "@/components/ui/input";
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
              className="h-56 w-full border-2 border-ink object-cover shadow-hard"
            />
            <button
              type="button"
              onClick={() => onChange({ photo: null })}
              className="absolute end-2 top-2 border-2 border-ink bg-cream px-2 py-1 font-mono text-[10px] font-bold uppercase"
            >
              remove
            </button>
          </div>
        ) : (
          <div className="flex h-56 flex-col items-center justify-center gap-2 border-2 border-dashed border-ink bg-surface-dim text-center">
            <span className="text-3xl" aria-hidden>📷</span>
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
          className="h-12 border-2 border-ink bg-cream font-mono text-base"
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
          className="h-12 border-2 border-ink bg-cream text-right text-base"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          Category *
        </span>
        <select
          value={basics.vertical}
          onChange={(e) => onChange({ vertical: e.target.value })}
          aria-label="Category"
          className="h-12 w-full border-2 border-ink bg-cream px-3 font-mono text-sm"
        >
          <option value="">Pick a category…</option>
          {verticals.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nameEn} — {v.nameFa}
            </option>
          ))}
        </select>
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
          className="border-2 border-ink bg-cream text-sm"
        />
      </label>
    </div>
  );
}
