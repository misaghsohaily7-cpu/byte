"use client";

import { useState } from "react";
import { Check, ExternalLink, LoaderCircle, X } from "lucide-react";

import { useToast } from "@/hooks/use-toast";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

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

const CHECK_STYLE: Record<string, string> = {
  found: "border-leaf-deep bg-leaf/15 text-leaf-deep",
  not_found: "border-brand-deep bg-brand/10 text-brand-deep",
  blocked: "border-mustard bg-mustard/15 text-crust",
  error: "border-line bg-surface-dim text-ink-soft",
};

export function VerificationsClient({ initial }: { initial: VerificationRow[] }) {
  const { toast } = useToast();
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
      toast({ title: action === "verify" ? "Creator verified ✓" : "Verification rejected" });
      setRejectId(null);
      setNote("");
    } catch {
      toast({ title: "Action failed", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  }

  if (rows.length === 0) {
    return (
      <div className="border-2 border-dashed border-line bg-surface p-8 text-center shadow-hard">
        <p className="font-mono text-sm text-ink-soft">No verification requests waiting.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
    <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    <ul className="space-y-3">
      {sliceAdminPage(rows, safePage, pageSize).map((r) => (
        <li key={r.id} className="surface-raised p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-sm font-bold" dir="ltr">
                @{r.instagramHandle ?? "—"}
              </p>
              <p className="font-mono text-[11px] text-ink-soft">
                {r.name ?? r.email}
                {typeof r.instagramFollowers === "number" ? ` · ${r.instagramFollowers.toLocaleString("en-US")} followers` : ""}
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5">
                <span
                  className={`border-2 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest ${CHECK_STYLE[r.handleCheckResult ?? ""] ?? CHECK_STYLE.error}`}
                >
                  handle check: {r.handleCheckResult ?? "not_checked"}
                </span>
                {r.handleCheckedAt && (
                  <span className="font-mono text-[9px] text-ink-soft">{r.handleCheckedAt.slice(0, 10)}</span>
                )}
              </p>
              {r.verificationNote && (
                <p className="mt-1 font-mono text-[10px] text-ink-soft">note: {r.verificationNote}</p>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap gap-1.5">
              {r.verificationProof && (
                <a
                  href={r.verificationProof}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[40px] items-center gap-1 border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-surface-dim"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden /> View proof
                </a>
              )}
              <button
                type="button"
                disabled={busyId === r.id}
                onClick={() => void act(r.id, "verify")}
                className="flex min-h-[40px] items-center gap-1 border-2 border-ink bg-leaf-deep px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-ink hover:bg-leaf/80 disabled:opacity-50"
              >
                {busyId === r.id ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Check className="h-3.5 w-3.5" aria-hidden />} Verify
              </button>
              <button
                type="button"
                disabled={busyId === r.id}
                onClick={() => { setRejectId(rejectId === r.id ? null : r.id); setNote(""); }}
                className="flex min-h-[40px] items-center gap-1 border-2 border-ink bg-surface px-3 font-mono text-[10px] font-bold uppercase tracking-widest text-brand hover:bg-brand/10 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden /> Reject
              </button>
            </div>
          </div>

          {rejectId === r.id && (
            <div className="mt-3 space-y-2 border-t-2 border-line pt-3">
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Reason (shown to the creator)…"
                className="w-full border-2 border-ink bg-cream p-2 font-mono text-xs"
              />
              <button
                type="button"
                disabled={busyId === r.id}
                onClick={() => void act(r.id, "reject", note)}
                className="min-h-[40px] border-2 border-ink bg-brand-deep px-4 font-mono text-[10px] font-bold uppercase tracking-widest text-surface disabled:opacity-50"
              >
                Confirm rejection
              </button>
            </div>
          )}
        </li>
      ))}
    </ul>
    <AdminListPagination page={safePage} pageSize={pageSize} total={rows.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    </div>
  );
}
