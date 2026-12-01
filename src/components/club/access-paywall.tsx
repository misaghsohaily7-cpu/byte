import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import type { ContentAccessLevel } from "@/data/types";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";

export function AccessPaywall({ level = "club", isFa }: { level?: ContentAccessLevel; isFa: boolean }) {
  const pro = level === "pro";
  return (
    <Surface asChild variant="raised" className="mx-auto w-full max-w-3xl p-6 text-start md:p-8">
      <aside dir={isFa ? "rtl" : "ltr"}>
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-base border-2 border-border bg-mustard shadow-hard-sm">
            <LockKeyhole className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-xl font-bold">
              {isFa ? (pro ? "محتوای BYTE STUDIO" : "محتوای BYTE LAB") : (pro ? "BYTE STUDIO content" : "BYTE LAB content")}
            </p>
            <p className="mt-2 leading-7 text-ink-soft">
              {isFa
                ? "عنوان و معرفی این محتوا برای همه قابل مشاهده است؛ برای دیدن آموزش کامل، سطح عضویت مربوط را انتخاب کن."
                : "The title and introduction are public. Choose the matching membership to read the complete guide."}
            </p>
            <Button asChild className="mt-5 text-xs">
              <Link href="/club">{isFa ? "دیدن پلن‌های عضویت" : "View memberships"}</Link>
            </Button>
          </div>
        </div>
      </aside>
    </Surface>
  );
}
