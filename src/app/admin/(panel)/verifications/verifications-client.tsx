"use client";

import { useState } from "react";
import { Check, ExternalLink, LoaderCircle, X } from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { Textarea } from "@/components/ui/textarea";
import { AdminEmptyState } from "@/components/admin/admin-ui";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";
import { useAdminLang } from "@/lib/admin/use-admin-lang";

export type VerificationRow = {
  id: string;
  name: string | null;
  email: string;
  instagramHandle: string | null;
  instagramFollowers: number | null;
  verificationProof: string | null;
  verificationNote: string | null;
  handleCheckResult: string | null;
  handleCheckedAt: string | null;
  isVerified: boolean;
  verifiedAt: string | null;
};

const CHECK_VARIANT: Record<string, BadgeProps["variant"]> = {
  found: "success",
  not_found: "brand",
  blocked: "mustard",
  error: "muted",
};

export function VerificationsClient({ initial }: { initial: VerificationRow[] }) {
  const { toast } = useToast();
  const { dir, isFa, text, num } = useAdminLang();
  const [rows, setRows] = useState(initial);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const safePage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)));

  async function act(id: string, action: "verify" | "reject", rejectNote?: string) {
    if (busyId) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/verifications/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: rejectNote ?? null }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setRows((prev) => prev.filter((r) => r.id !== id));
      window.dispatchEvent(new Event("byte:approvals-updated"));
      toast({
        title:
          action === "verify"
            ? text("کریتور تأیید شد ✓", "Creator verified ✓")
            : text("درخواست رد شد", "Verification rejected"),
      });
      setRejectId(null);
      setNote("");
    } catch {
      toast({ title: text("عملیات ناموفق بود", "Action failed"), variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  if (rows.length === 0) {
    return (
      <AdminEmptyState message={text("هیچ درخواست تأیید هویتی در انتظار نیست.", "No verification requests waiting.")} />
    );
  }

  return (
    <div className="space-y-3" dir={dir} data-number-locale={isFa ? undefined : "latin"}>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
      <ul className="space-y-3">
        {sliceAdminPage(rows, safePage, pageSize).map((r) => (
          <li key={r.id}>
            <Surface variant="raised" className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold" dir="ltr">
                    @{r.instagramHandle ?? "—"}
                  </p>
                  <p className="font-body text-xs text-ink-soft">
                    {r.name ?? r.email}
                    {typeof r.instagramFollowers === "number"
                      ? isFa
                        ? ` · ${num(r.instagramFollowers.toLocaleString("en-US"))} دنبال‌کننده`
                        : ` · ${r.instagramFollowers.toLocaleString("en-US")} followers`
                      : ""}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={CHECK_VARIANT[r.handleCheckResult ?? ""] ?? "muted"}
                      size="xs"
                      className="font-mono uppercase tracking-wider"
                    >
                      {text("بررسی آیدی:", "handle check:")} {r.handleCheckResult ?? "not_checked"}
                    </Badge>
                    {r.handleCheckedAt && (
                      <span dir="ltr" className="font-mono text-[9px] text-ink-soft">{r.handleCheckedAt.slice(0, 10)}</span>
                    )}
                  </div>
                  {r.verificationNote && (
                    <p className="mt-1 font-body text-xs text-ink-soft">
                      {text("یادداشت:", "note:")} {r.verificationNote}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {r.verificationProof && (
                    <Button variant="outline" size="sm" asChild className="gap-1.5 font-body text-xs font-bold">
                      <a href={r.verificationProof} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden /> {text("مشاهده مدرک", "View proof")}
                      </a>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="success"
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => void act(r.id, "verify")}
                    className="gap-1.5 font-body text-xs font-bold"
                  >
                    {busyId === r.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />}{" "}
                    {text("تأیید", "Verify")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => { setRejectId(rejectId === r.id ? null : r.id); setNote(""); }}
                    className="gap-1.5 border-brand-deep font-body text-xs font-bold text-brand-deep hover:bg-brand-deep hover:text-surface"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden /> {text("رد کردن", "Reject")}
                  </Button>
                </div>
              </div>

              {rejectId === r.id && (
                <div className="mt-3 space-y-2 border-t-2 border-line pt-3">
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder={text("دلیل رد درخواست (به کریتور نمایش داده می‌شود)…", "Reason (shown to the creator)…")}
                    className="bg-cream font-body text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => void act(r.id, "reject", note)}
                    className="font-body text-xs font-bold"
                  >
                    {text("ثبت رد درخواست", "Confirm rejection")}
                  </Button>
                </div>
              )}
            </Surface>
          </li>
        ))}
      </ul>
      <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    </div>
  );
}
