import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import type { ContentAccessLevel } from "@/data/types";
import { RetroButton } from "@/components/retro/retro-button";

export function AccessPaywall({ level = "club", isFa }: { level?: ContentAccessLevel; isFa: boolean }) {
  const pro = level === "pro";
  return (
    <aside className="mx-auto w-full max-w-3xl border-2 border-ink bg-surface p-6 text-start shadow-hard md:p-8" dir={isFa ? "rtl" : "ltr"}>
      <div className="flex items-start gap-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center border-2 border-ink bg-mustard shadow-hard-sm">
          <LockKeyhole className="h-5 w-5" aria-hidden />
        </span>
        <div>
          <p className="font-display text-xl font-bold">
            {isFa ? (pro ? "محتوای بایت حرفه‌ای" : "محتوای بایت‌کلاب") : (pro ? "BYTE Pro content" : "BYTE Club content")}
          </p>
          <p className="mt-2 leading-7 text-ink-soft">
            {isFa
              ? "عنوان و معرفی این محتوا برای همه قابل مشاهده است؛ برای دیدن آموزش کامل، سطح عضویت مربوط را انتخاب کن."
              : "The title and introduction are public. Choose the matching membership to read the complete guide."}
          </p>
          <RetroButton asChild tone="primary" className="mt-5 font-mono text-xs">
            <Link href="/club">{isFa ? "دیدن پلن‌های عضویت" : "View memberships"}</Link>
          </RetroButton>
        </div>
      </div>
    </aside>
  );
}
