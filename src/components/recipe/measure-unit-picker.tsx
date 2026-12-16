"use client";

import { useId } from "react";
import { SegmentedTabs } from "@/components/ui/tabs";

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
    <div dir={isFa ? "rtl" : "ltr"} className="no-print min-w-0 max-w-full space-y-2">
      <div className="flex flex-col gap-1.5">
        <span id={id} className="font-body text-xs font-bold text-ink">
          {isFa ? "نمایش اندازه‌ها" : "Show amounts in"}
        </span>
        <SegmentedTabs
          dir={isFa ? "rtl" : "ltr"}
          ariaLabelledBy={id}
          value={value}
          onValueChange={onChange}
          className="w-full min-w-0 max-w-full"
          triggerClassName="min-w-0 px-2 py-1.5 font-body text-[11px] font-bold normal-case tracking-normal leading-tight"
          options={[
            { value: "mass", label: isFa ? "وزن · گرم" : "Weight · g" },
            { value: "volume", label: isFa ? "حجم · ml" : "Volume · ml" },
            { value: "cup", label: isFa ? "کاپ · ۲۴۰ml" : "Cup · 240ml" },
          ]}
        />
      </div>
      <p className="max-w-[58ch] text-[11px] leading-5 text-ink-soft">
        {isFa
          ? "اگر اطلاعات معتبرِ لازم برای تبدیل ماده‌ای موجود نباشد، واحد اصلی همان ماده حفظ می‌شود."
          : "If verified conversion data is unavailable for an ingredient, its original unit stays visible."}
      </p>
    </div>
  );
}
