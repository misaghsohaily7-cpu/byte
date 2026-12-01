import Link from "next/link";
import { Eye, PencilLine } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Rail E8 — the unmissable draft-preview banner. Server component; sticky,
 * top z-index above the public header, retro warning tones (mustard on ink
 * border per the BYTE palette). Carries the way back to the editor.
 */
export function PreviewBanner({ slug }: { slug: string }) {
  return (
    <div
      role="status"
      dir="ltr"
      className="sticky top-0 z-[70] flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b-2 border-border bg-mustard px-4 py-2 text-center font-mono text-[11px] font-bold uppercase tracking-widest text-ink-on-accent"
    >
      <span className="flex items-center gap-1.5">
        <Eye className="h-3.5 w-3.5" aria-hidden />
        PREVIEW MODE — <span dir="rtl">پیش‌نمایش</span> · this content is not public
      </span>
      <Button asChild size="xs" variant="ink">
        <Link href={`/admin/recipes/${encodeURIComponent(slug)}/edit`}>
          <PencilLine className="h-3 w-3" aria-hidden />
          Edit →
        </Link>
      </Button>
    </div>
  );
}
