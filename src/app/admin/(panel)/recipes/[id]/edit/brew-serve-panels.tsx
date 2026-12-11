"use client";

/**
 * brew-serve-panels.tsx — the bar-surface parameter panels of the recipe
 * edit client (R1/P3; split from edit-client.tsx, Rail 10): BREW.PARAMS
 * (coffee) and SERVE.PARAMS (drinks). Inputs are strings; on save the shell
 * converts numerics (G1: garbage → null, never 0).
 */
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";

import { Field, type BrewShape, type ServeShape } from "./edit-shared";

/** R1/P3 — BREW.PARAMS panel (coffee) */
export function BrewParamsSection({
  visible,
  value,
  onChange,
}: {
  visible: boolean;
  value: BrewShape;
  onChange: (patch: Partial<BrewShape>) => void;
}) {
  return (
    <Surface variant="raised" asChild className="p-4">
      <section hidden={!visible} data-number-locale="latin">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          BREW.PARAMS
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Temp (°C)">
            <Input
              value={value.temp_c ?? ""}
              onChange={(e) => onChange({ temp_c: e.target.value })}
              dir="ltr"
              inputMode="numeric"
              placeholder="93"
            />
          </Field>
          <Field label="Time (min)">
            <Input
              value={value.time_min ?? ""}
              onChange={(e) => onChange({ time_min: e.target.value })}
              dir="ltr"
              inputMode="numeric"
              placeholder="4"
            />
          </Field>
          <Field label="Grind (FA)">
            <Input value={value.grind_fa ?? ""} onChange={(e) => onChange({ grind_fa: e.target.value })} dir="rtl" />
          </Field>
          <Field label="Grind (EN)">
            <Input value={value.grind_en ?? ""} onChange={(e) => onChange({ grind_en: e.target.value })} dir="ltr" />
          </Field>
          <Field label="Ratio label (e.g. 1:16)">
            <Input value={value.ratio_label ?? ""} onChange={(e) => onChange({ ratio_label: e.target.value })} dir="ltr" />
          </Field>
        </div>
      </section>
    </Surface>
  );
}

/** R1/P3 — SERVE.PARAMS panel (drinks) */
export function ServeParamsSection({
  visible,
  value,
  onChange,
}: {
  visible: boolean;
  value: ServeShape;
  onChange: (patch: Partial<ServeShape>) => void;
}) {
  return (
    <Surface variant="raised" asChild className="p-4">
      <section hidden={!visible} data-number-locale="latin">
        <p className="mb-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
          SERVE.PARAMS
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Glass (FA)">
            <Input value={value.glass_fa ?? ""} onChange={(e) => onChange({ glass_fa: e.target.value })} dir="rtl" />
          </Field>
          <Field label="Glass (EN)">
            <Input value={value.glass_en ?? ""} onChange={(e) => onChange({ glass_en: e.target.value })} dir="ltr" />
          </Field>
          <Field label="Serve temp">
            <Select value={value.serve_temp ?? "none"} onValueChange={(v) => onChange({ serve_temp: v === "none" ? null : v })}>
              <SelectTrigger dir="ltr">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— none —</SelectItem>
                <SelectItem value="hot">HOT / گرم</SelectItem>
                <SelectItem value="cold">COLD / سرد</SelectItem>
                <SelectItem value="iced">ICED / با یخ</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <label className="flex cursor-pointer items-center gap-3 pt-6">
            <Switch checked={value.ice === true} onCheckedChange={(v) => onChange({ ice: v })} />
            <span className="font-mono text-[11px] font-bold uppercase tracking-widest">Ice / یخ</span>
          </label>
          <Field label="Note (FA)">
            <Input value={value.note_fa ?? ""} onChange={(e) => onChange({ note_fa: e.target.value })} dir="rtl" />
          </Field>
          <Field label="Note (EN)">
            <Input value={value.note_en ?? ""} onChange={(e) => onChange({ note_en: e.target.value })} dir="ltr" />
          </Field>
        </div>
      </section>
    </Surface>
  );
}
