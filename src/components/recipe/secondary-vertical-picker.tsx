"use client";

export function SecondaryVerticalPicker({ verticals, primary, value, onChange }: {
  verticals: { id: string; nameFa: string; nameEn: string }[];
  primary: string;
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return <fieldset className="space-y-2" dir="rtl">
    <legend className="text-sm font-bold">ورتیکال‌های مرتبط / Related verticals</legend>
    <p className="text-xs leading-6 text-ink-soft">در این دسته‌ها نیز پیدا می‌شود؛ حالت راهنما و محاسبات از ورتیکال اصلی پیروی می‌کنند.</p>
    <div className="flex flex-wrap gap-2">{verticals.filter((v) => v.id !== primary).map((v) => <label key={v.id} className="flex min-h-11 cursor-pointer items-center gap-2 border-2 border-line bg-surface px-3 py-2 text-sm">
      <input type="checkbox" checked={value.includes(v.id)} onChange={(event) => onChange(event.target.checked ? [...new Set([...value, v.id])] : value.filter((id) => id !== v.id))} className="h-4 w-4 accent-[var(--mustard)]" />
      <span>{v.nameFa} / {v.nameEn}</span>
    </label>)}</div>
  </fieldset>;
}
