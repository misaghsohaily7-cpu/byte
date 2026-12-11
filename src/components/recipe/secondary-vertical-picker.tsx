"use client";

import { Checkbox } from "@/components/ui/checkbox";

export function SecondaryVerticalPicker({ verticals, primary, value, onChange }: {
  verticals: { id: string; nameFa: string; nameEn: string }[];
  primary: string;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <fieldset className="space-y-2" dir="rtl">
      <legend className="text-sm font-bold">ورتیکال‌های مرتبط / Related verticals</legend>
      <p className="text-xs leading-6 text-ink-soft">در این دسته‌ها نیز پیدا می‌شود؛ حالت راهنما و محاسبات از ورتیکال اصلی پیروی می‌کنند.</p>
      <div className="flex flex-wrap gap-2">
        {verticals.filter((v) => v.id !== primary).map((v) => {
          const checked = value.includes(v.id);
          return (
            <label
              key={v.id}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-base border-2 border-border bg-secondary-background px-3 py-2 text-sm shadow-hard-xs transition-colors hover:bg-surface-dim"
            >
              <Checkbox
                checked={checked}
                onCheckedChange={(next) =>
                  onChange(next === true ? [...new Set([...value, v.id])] : value.filter((id) => id !== v.id))
                }
              />
              <span>{v.nameFa} / {v.nameEn}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
