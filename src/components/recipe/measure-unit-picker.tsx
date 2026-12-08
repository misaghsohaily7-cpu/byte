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
    <div dir={isFa ? "rtl" : "ltr"} className="no-print min-w-0 max-w-full space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span id={id} className="font-body text-xs font-semibold sm:text-sm">
          {isFa ? "نمایش اندازه‌ها" : "Show amounts in"}
        </span>
        <SegmentedTabs
          dir={isFa ? "rtl" : "ltr"}
          ariaLabelledBy={id}
          value={value}
          onValueChange={onChange}
          className="w-full sm:w-auto"
          triggerClassName="font-body text-xs sm:text-sm font-semibold normal-case tracking-normal px-2 py-1.5 sm:px-3"
          options={[
            { value: "mass", label: isFa ? "وزن · گرم" : "Weight · g" },
            { value: "volume", label: isFa ? "حجم · میلی‌لیتر" : "Volume · ml" },
            { value: "cup", label: isFa ? "کاپ · ۲۴۰ میلی‌لیتر" : "BYTE cup · 240 ml" },
          ]}
        />
      </div>
      <p className="max-w-[58ch] text-xs leading-5 text-ink-soft">
        {isFa
          ? "اگر اطلاعات معتبرِ لازم برای تبدیل ماده‌ای موجود نباشد، واحد اصلی همان ماده حفظ می‌شود."
          : "If verified conversion data is unavailable for an ingredient, its original unit stays visible."}
      </p>
    </div>
  );
}
