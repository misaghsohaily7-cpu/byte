"use client";

import { useId } from "react";

export type MeasureDisplayUnit = "mass" | "volume" | "cup";

export function MeasureUnitPicker({
  value,
  onChange,
  isFa,
}: {
  value: MeasureDisplayUnit;
  onChange: (value: MeasureDisplayUnit) => void;
  isFa: boolean;
}) {
  const id = useId();
  return (
    <div dir={isFa ? "rtl" : "ltr"} className="no-print space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span id={id} className="font-body text-sm font-semibold">
          {isFa ? "نمایش اندازه‌ها" : "Show amounts in"}
        </span>
        <div role="group" aria-labelledby={id} className="inline-flex flex-wrap gap-1.5">
          {([
            { value: "mass", fa: "وزن · گرم", en: "Weight · g" },
            { value: "volume", fa: "حجم · میلی‌لیتر", en: "Volume · ml" },
            { value: "cup", fa: "کاپ · ۲۴۰ میلی‌لیتر", en: "BYTE cup · 240 ml" },
          ] as const).map((option) => {
            const selected = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onChange(option.value)}
                className={`min-h-10 border-2 border-ink px-3 py-1.5 font-body text-sm font-semibold shadow-hard-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-deep ${selected ? "bg-mustard text-ink" : "bg-surface text-ink hover:bg-surface-dim"}`}
              >
                {isFa ? option.fa : option.en}
              </button>
            );
          })}
        </div>
      </div>
      <p className="max-w-[58ch] text-xs leading-5 text-ink-soft">
        {isFa
          ? "اگر اطلاعات معتبرِ لازم برای تبدیل ماده‌ای موجود نباشد، واحد اصلی همان ماده حفظ می‌شود."
          : "If verified conversion data is unavailable for an ingredient, its original unit stays visible."}
      </p>
    </div>
  );
}
