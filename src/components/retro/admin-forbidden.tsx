import Link from "next/link";
import { ShieldAlert } from "lucide-react";

/**
 * P2 role panels — the retro 403 for ADMIN-ONLY panel pages visited by an
 * editor (or lower). Rendered server-side inside AdminChrome, so the shell
 * stays intact and the honest mono notice replaces the content. The APIs
 * behind these pages enforce the same rule independently — this is UX,
 * never the wall. dir=ltr per the admin-panel convention.
 */
export function AdminForbidden({
  page,
  role,
}: {
  page: string;
  role: string | null;
}) {
  return (
    <div dir="ltr" className="mx-auto max-w-lg py-10">
      <div className="border-2 border-ink bg-surface p-6 shadow-hard">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-brand" aria-hidden />
          <h1 className="font-mono text-sm font-bold uppercase tracking-widest">
            403 · Access denied
          </h1>
        </div>
        <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
          {page} · role: {role ?? "unknown"}
        </p>
        <p dir="rtl" className="mt-4 text-sm leading-7 text-ink-soft">
          این بخش مخصوص <b>ادمین</b> است. نقش شما ({role ?? "unknown"}) به آن دسترسی
          ندارد — و APIهایش هم مستقل رد می‌کنند؛ چیزی فاش نشده.
        </p>
        <p className="mt-2 font-mono text-xs leading-relaxed text-ink-soft">
          This area is ADMIN-only. Your role does not grant it — the APIs
          refuse the call independently, so nothing was exposed.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link
            href="/admin/content"
            className="inline-flex min-h-[40px] items-center gap-2 border-2 border-ink bg-mustard px-4 font-mono text-[11px] font-bold uppercase tracking-widest text-ink shadow-hard-sm hover:bg-brand"
          >
            ← Content desk
          </Link>
          <Link
            href="/admin/approvals"
            className="inline-flex min-h-[40px] items-center gap-2 border-2 border-ink bg-surface px-4 font-mono text-[11px] font-bold uppercase tracking-widest text-ink shadow-hard-sm hover:bg-surface-dim"
          >
            Approvals
          </Link>
        </div>
      </div>
    </div>
  );
}
