"use client";

/**
 * PHASE 3A — admin partner moderation table: filters (all/pending/approved/
 * suspended), row actions approve/reject/suspend, inline commission edit
 * (0–50) and the isTrusted switch. All writes go through
 * PUT /api/admin/partners/[id] (requireAdmin boundary).
 */

import { useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type PartnerRow = {
  id: string;
  businessName: string;
  slug: string;
  status: string;
  commissionRate: number;
  isTrusted: boolean;
  createdAt: string;
  ownerEmail: string;
  ownerName: string | null;
  verticals: { id: string; nameEn: string; nameFa: string }[];
  productCount: number;
  recipeCount: number;
};

const FILTERS = ["all", "pending", "approved", "suspended"] as const;

function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "approved"
      ? "border-leaf-deep bg-leaf/10 text-leaf-deep"
      : status === "pending"
        ? "border-brand bg-brand/10 text-brand-deep"
        : status === "rejected"
          ? "border-crust bg-crust/10 text-crust"
          : "border-ink bg-ink/10 text-ink";
  return (
    <span aria-label={status} title={status} className={cn("border-2 px-1 py-0.5 font-mono text-[8px] font-bold uppercase tracking-normal sm:px-1.5 sm:text-[9px] sm:tracking-widest", tone)}>
      <span className="sm:hidden">{status === "approved" ? "OK" : status === "pending" ? "WAIT" : status === "suspended" ? "HOLD" : "NO"}</span>
      <span className="hidden sm:inline">{status}</span>
    </span>
  );
}

export function PartnersClient({ initial }: { initial: PartnerRow[] }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<PartnerRow[]>(initial);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [commission, setCommission] = useState<Record<string, string>>({});

  const filtered = filter === "all" ? rows : rows.filter((r) => r.status === filter);
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = sliceAdminPage(filtered, safePage, pageSize);
  const pendingCount = rows.filter((r) => r.status === "pending").length;

  async function patch(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/partners/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...body } as PartnerRow : r)));
        window.dispatchEvent(new Event("byte:approvals-updated"));
        return true;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      toast({ title: "Update failed", description: data.error ?? "", variant: "destructive" });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function refetch(next: (typeof FILTERS)[number]) {
    setPage(1);
    setFilter(next);
    const res = await fetch(`/api/admin/partners?status=${next}`, { cache: "no-store" });
    if (res.ok) {
      const data = (await res.json()) as { partners?: PartnerRow[] };
      setRows(data.partners ?? []);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => void refetch(f)}
            aria-pressed={filter === f}
            className={cn(
              "min-h-[32px] border-2 px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors",
              filter === f ? "border-ink bg-ink text-cream" : "border-line bg-cream text-ink-soft hover:border-ink hover:text-ink",
            )}
          >
            {f}
            {f === "pending" && pendingCount > 0 ? ` (${pendingCount})` : ""}
          </button>
        ))}
      </div>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <ul className="hidden" aria-label="Partner accounts">
        {visible.length === 0 && <li className="surface-raised p-5 text-center font-mono text-xs text-ink-soft">no partners in this filter</li>}
        {visible.map((p) => (
          <li key={p.id} className="surface-raised-sm min-w-0 space-y-3 p-3">
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0"><p className="break-words font-semibold" dir="rtl">{p.businessName}</p><Link href={`/partners/${p.slug}`} className="break-all font-mono text-[10px] text-ink-soft hover:text-brand">/partners/{p.slug}</Link><p className="mt-1 break-all text-xs text-ink-soft">{p.ownerName ?? p.ownerEmail}<span className="block">{p.ownerName ? p.ownerEmail : ""}</span></p></div>
              <StatusBadge status={p.status} />
            </div>
            <div className="flex flex-wrap gap-1">{p.verticals.map((v) => <span key={v.id} className="border-2 border-line bg-cream px-1 py-px font-mono text-[9px] font-bold uppercase text-ink-soft">{v.nameEn}</span>)}<span className="w-full font-mono text-[9px] text-ink-soft">{p.productCount} products · {p.recipeCount} recipes</span></div>
            <div className="grid grid-cols-2 gap-3 border-y border-line py-3">
              <div><p className="mb-1 font-mono text-[9px] font-bold uppercase text-ink-soft">Commission</p><div className="flex items-center gap-1"><Input inputMode="decimal" aria-label={`commission rate for ${p.slug}`} value={commission[p.id] ?? String(p.commissionRate)} onChange={(e) => setCommission((m) => ({ ...m, [p.id]: e.target.value }))} className="h-8 min-w-0 border-2 border-ink bg-cream px-2 text-right" /><span className="text-[9px] text-ink-soft">%</span><button type="button" disabled={busyId === p.id} onClick={() => { const rate = Number(commission[p.id] ?? p.commissionRate); if (!Number.isFinite(rate) || rate < 0 || rate > 50) { toast({ title: "Commission must be 0–50", variant: "destructive" }); return; } void patch(p.id, { commissionRate: rate }); }} className="min-h-8 border-2 border-ink bg-cream px-2 text-[9px] font-bold uppercase shadow-hard-sm disabled:opacity-40">set</button></div></div>
              <label className="flex items-center justify-between gap-2"><span className="font-mono text-[9px] font-bold uppercase text-ink-soft">Trusted</span><Switch checked={p.isTrusted} disabled={busyId === p.id} aria-label={`toggle trusted for ${p.slug}`} onCheckedChange={(next) => void patch(p.id, { isTrusted: next })} className="data-[state=checked]:bg-leaf data-[state=unchecked]:bg-input" /></label>
              <div><p className="font-mono text-[9px] font-bold uppercase text-ink-soft">Created</p><p className="text-xs">{p.createdAt.slice(0, 10)}</p></div>
            </div>
            <div className="flex flex-wrap gap-2">
              {p.status === "pending" && <><button type="button" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="min-h-9 flex-1 border-2 border-leaf-deep bg-leaf/10 px-2 text-[10px] font-bold uppercase text-leaf-deep shadow-hard-sm disabled:opacity-40">approve</button><button type="button" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "rejected" })} className="min-h-9 flex-1 border-2 border-brand bg-brand/10 px-2 text-[10px] font-bold uppercase text-brand-deep shadow-hard-sm disabled:opacity-40">reject</button></>}
              {p.status === "approved" && <button type="button" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "suspended" })} className="min-h-9 flex-1 border-2 border-ink bg-cream px-2 text-[10px] font-bold uppercase shadow-hard-sm disabled:opacity-40">suspend</button>}
              {p.status === "suspended" && <button type="button" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="min-h-9 flex-1 border-2 border-leaf-deep bg-leaf/10 px-2 text-[10px] font-bold uppercase text-leaf-deep shadow-hard-sm disabled:opacity-40">restore</button>}
              {busyId === p.id && <LoaderCircle className="h-4 w-4 animate-spin self-center text-ink-soft" aria-label="Saving partner" />}
            </div>
          </li>
        ))}
      </ul>

      <div className="min-w-0 surface-raised">
        <table className="w-full table-fixed border-collapse text-xs">
          <colgroup><col className="w-[42%] sm:w-[17%]" /><col className="hidden sm:table-column sm:w-[14%]" /><col className="hidden sm:table-column sm:w-[18%]" /><col className="w-[18%] sm:w-[10%]" /><col className="w-[22%] sm:w-[14%]" /><col className="hidden sm:table-column sm:w-[7%]" /><col className="hidden sm:table-column sm:w-[9%]" /><col className="w-[18%] sm:w-[11%]" /></colgroup>
          <thead>
            <tr className="border-b-2 border-ink bg-ink font-mono text-[10px] uppercase tracking-widest text-cream">
              <th scope="col" className="px-1 py-2 text-start text-[8px] font-bold sm:px-3 sm:py-2.5 sm:text-[10px]">Business</th>
              <th scope="col" className="hidden px-3 py-2.5 text-start font-bold sm:table-cell">Owner</th>
              <th scope="col" className="hidden px-3 py-2.5 text-start font-bold sm:table-cell">Worlds</th>
              <th scope="col" className="px-1 py-2 text-start text-[8px] font-bold sm:px-3 sm:py-2.5 sm:text-[10px]">Status</th>
              <th scope="col" className="px-1 py-2 text-start text-[8px] font-bold sm:px-2 sm:py-2.5 sm:text-[10px]">Rate</th>
              <th scope="col" className="hidden px-3 py-2.5 text-start font-bold sm:table-cell">Trusted</th>
              <th scope="col" className="hidden px-3 py-2.5 text-start font-bold sm:table-cell">Created</th>
              <th scope="col" className="px-1 py-2 text-end text-[8px] font-bold sm:px-3 sm:py-2.5 sm:text-[10px]">Actions</th>
            </tr>
          </thead>
          <tbody className="font-mono text-xs">
            {visible.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-soft">no partners in this filter</td></tr>
            )}
            {visible.map((p) => (
              <tr key={p.id} className="border-b border-line hover:bg-surface-dim/60">
                <td className="break-words px-1 py-2 sm:px-3 sm:py-2.5">
                  <p className="font-semibold" dir="rtl">{p.businessName}</p>
                  <Link href={`/partners/${p.slug}`} className="hidden text-[10px] uppercase tracking-wider text-ink-soft hover:text-brand sm:inline">
                    /partners/{p.slug}
                  </Link>
                  <span className="mt-1 block break-all text-[8px] text-ink-soft sm:hidden">{p.ownerName ?? p.ownerEmail} · {p.verticals.map((v) => v.nameEn).join(", ")} · {p.isTrusted ? "trusted" : "not trusted"}</span>
                </td>
                <td className="hidden break-all px-2 py-2.5 text-ink-soft sm:table-cell">{p.ownerEmail}</td>
                <td className="hidden px-2 py-2.5 sm:table-cell">
                  <div className="flex flex-wrap gap-1">
                    {p.verticals.map((v) => (
                      <span key={v.id} className="border-2 border-line bg-cream px-1 py-px text-[9px] font-bold uppercase text-ink-soft">{v.nameEn}</span>
                    ))}
                  </div>
                  <span className="mt-1 block text-[9px] uppercase text-ink-soft">
                    {p.productCount}p · {p.recipeCount}r
                  </span>
                </td>
                <td className="px-1 py-2 sm:px-3 sm:py-2.5"><StatusBadge status={p.status} /></td>
                <td className="px-1 py-2 sm:px-3 sm:py-2.5">
                  <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center">
                    <Input
                      inputMode="decimal"
                      aria-label={`commission rate for ${p.slug}`}
                      value={commission[p.id] ?? String(p.commissionRate)}
                      onChange={(e) => setCommission((m) => ({ ...m, [p.id]: e.target.value }))}
                      className="h-7 w-10 min-w-0 border-2 border-ink bg-cream px-1 text-right text-[9px] sm:h-8 sm:w-12 sm:text-base"
                    />
                    <span className="text-[9px] text-ink-soft">%</span>
                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={() => {
                        const rate = Number(commission[p.id] ?? p.commissionRate);
                        if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
                          toast({ title: "Commission must be 0–50", variant: "destructive" });
                          return;
                        }
                        void patch(p.id, { commissionRate: rate });
                      }}
                      className="border-2 border-ink bg-cream px-1 py-0.5 text-[8px] font-bold uppercase shadow-hard-sm disabled:opacity-40 sm:py-1 sm:text-[9px]"
                    >
                      set
                    </button>
                  </div>
                </td>
                <td className="hidden px-2 py-2.5 sm:table-cell">
                  <Switch
                    checked={p.isTrusted}
                    disabled={busyId === p.id}
                    aria-label={`toggle trusted for ${p.slug}`}
                    onCheckedChange={(next) => void patch(p.id, { isTrusted: next })}
                    className="data-[state=checked]:bg-leaf data-[state=unchecked]:bg-input"
                  />
                </td>
                <td className="hidden px-2 py-2.5 text-ink-soft sm:table-cell">{p.createdAt.slice(0, 10)}</td>
                <td className="px-1 py-2 sm:px-2 sm:py-2.5">
                  <div className="flex flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:justify-end sm:gap-1.5">
                    {p.status === "pending" && (
                      <>
                        <button type="button" disabled={busyId === p.id}
                          onClick={() => void patch(p.id, { status: "approved" })}
                          className="min-w-0 max-w-full whitespace-normal break-all border-2 border-leaf-deep bg-leaf/10 px-0 py-1 text-[7px] font-bold uppercase leading-tight text-leaf-deep shadow-hard-sm disabled:opacity-40 sm:px-2 sm:text-[9px]">
                          approve
                        </button>
                        <button type="button" disabled={busyId === p.id}
                          onClick={() => void patch(p.id, { status: "rejected" })}
                          className="min-w-0 max-w-full whitespace-normal break-all border-2 border-brand bg-brand/10 px-0 py-1 text-[7px] font-bold uppercase leading-tight text-brand-deep shadow-hard-sm disabled:opacity-40 sm:px-2 sm:text-[9px]">
                          reject
                        </button>
                      </>
                    )}
                    {p.status === "approved" && (
                      <button type="button" disabled={busyId === p.id}
                        onClick={() => void patch(p.id, { status: "suspended" })}
                        className="min-w-0 max-w-full whitespace-normal break-all border-2 border-ink bg-cream px-0 py-1 text-[7px] font-bold uppercase leading-tight shadow-hard-sm disabled:opacity-40 sm:px-2 sm:text-[9px]">
                        suspend
                      </button>
                    )}
                    {p.status === "suspended" && (
                      <button type="button" disabled={busyId === p.id}
                        onClick={() => void patch(p.id, { status: "approved" })}
                        className="min-w-0 max-w-full whitespace-normal break-all border-2 border-leaf-deep bg-leaf/10 px-0 py-1 text-[7px] font-bold uppercase leading-tight text-leaf-deep shadow-hard-sm disabled:opacity-40 sm:px-2 sm:text-[9px]">
                        restore
                      </button>
                    )}
                    {busyId === p.id && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    </div>
  );
}
