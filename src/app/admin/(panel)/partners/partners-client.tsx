"use client";

/**
 * PHASE 3A — admin partner moderation table: filters (all/pending/approved/
 * suspended), row actions approve/reject/suspend, inline commission edit
 * (0–50) and the isTrusted switch. All writes go through
 * PUT /api/admin/partners/[id] (requireAdmin boundary).
 */

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminEmptyState } from "@/components/admin/admin-ui";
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

const STATUS_VARIANT: Record<string, BadgeProps["variant"]> = {
  approved: "success",
  pending: "brand",
  rejected: "mustard",
  suspended: "muted",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant={STATUS_VARIANT[status] ?? "neutral"}
      size="xs"
      aria-label={status}
      title={status}
      className="font-mono uppercase tracking-wider"
    >
      {status}
    </Badge>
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
  const refetchAbortRef = useRef<AbortController | null>(null);

  const filtered = useMemo(
    () => (filter === "all" ? rows : rows.filter((r) => r.status === filter)),
    [rows, filter],
  );
  const safePage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const visible = useMemo(() => sliceAdminPage(filtered, safePage, pageSize), [filtered, safePage, pageSize]);
  const pendingCount = useMemo(() => rows.filter((r) => r.status === "pending").length, [rows]);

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
    refetchAbortRef.current?.abort();
    const controller = new AbortController();
    refetchAbortRef.current = controller;
    try {
      const res = await fetch(`/api/admin/partners?status=${next}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as { partners?: PartnerRow[] };
        if (!controller.signal.aborted) setRows(data.partners ?? []);
      }
    } catch {
      /* aborted or transient network error */
    }
  }

  function saveCommission(p: PartnerRow) {
    const rate = Number(commission[p.id] ?? p.commissionRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
      toast({ title: "Commission must be 0–50", variant: "destructive" });
      return;
    }
    void patch(p.id, { commissionRate: rate });
  }

  return (
    <div className="space-y-3" data-number-locale="latin">
      <Tabs value={filter} onValueChange={(value) => void refetch(value as (typeof FILTERS)[number])}>
        <TabsList>
          {FILTERS.map((f) => (
            <TabsTrigger key={f} value={f} className="gap-1.5 font-mono text-[10px] uppercase tracking-wider">
              {f}
              {f === "pending" && pendingCount > 0 && (
                <Badge variant={filter === f ? "default" : "brand"} size="xs">
                  {pendingCount}
                </Badge>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <ul className="space-y-3 md:hidden" aria-label="Partner accounts">
        {visible.length === 0 && (
          <li>
            <AdminEmptyState message="no partners in this filter" />
          </li>
        )}
        {visible.map((p) => (
          <li key={p.id}>
            <Surface variant="raised" className="min-w-0 space-y-3 p-3">
              <div className="flex min-w-0 items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold" dir="rtl">{p.businessName}</p>
                  <Link href={`/partners/${p.slug}`} className="break-all font-mono text-[10px] text-ink-soft hover:text-brand">
                    /partners/{p.slug}
                  </Link>
                  <p className="mt-1 break-all text-xs text-ink-soft">
                    {p.ownerName ?? p.ownerEmail}
                    <span className="block">{p.ownerName ? p.ownerEmail : ""}</span>
                  </p>
                </div>
                <StatusBadge status={p.status} />
              </div>
              <div className="flex flex-wrap gap-1">
                {p.verticals.map((v) => (
                  <Badge key={v.id} variant="muted" size="xs" className="font-mono uppercase">{v.nameEn}</Badge>
                ))}
                <span className="w-full font-mono text-[9px] text-ink-soft">{p.productCount} products · {p.recipeCount} recipes</span>
              </div>
              <div className="grid grid-cols-2 gap-3 border-y border-line py-3">
                <div>
                  <p className="mb-1 font-mono text-[9px] font-bold uppercase text-ink-soft">Commission</p>
                  <div className="flex items-center gap-1">
                    <Input
                      inputMode="decimal"
                      aria-label={`commission rate for ${p.slug}`}
                      value={commission[p.id] ?? String(p.commissionRate)}
                      onChange={(e) => setCommission((m) => ({ ...m, [p.id]: e.target.value }))}
                      className="h-8 min-w-0 bg-cream px-2 text-right font-mono text-xs"
                    />
                    <span className="text-[9px] text-ink-soft">%</span>
                    <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => saveCommission(p)} className="font-mono uppercase">
                      set
                    </Button>
                  </div>
                </div>
                <label className="flex cursor-pointer items-center justify-between gap-2">
                  <span className="font-mono text-[9px] font-bold uppercase text-ink-soft">Trusted</span>
                  <Switch
                    size="sm"
                    checked={p.isTrusted}
                    disabled={busyId === p.id}
                    aria-label={`toggle trusted for ${p.slug}`}
                    onCheckedChange={(next) => void patch(p.id, { isTrusted: next })}
                  />
                </label>
                <div>
                  <p className="font-mono text-[9px] font-bold uppercase text-ink-soft">Created</p>
                  <p className="font-mono text-xs">{p.createdAt.slice(0, 10)}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {p.status === "pending" && (
                  <>
                    <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="flex-1 font-mono uppercase">
                      approve
                    </Button>
                    <Button type="button" variant="destructive" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "rejected" })} className="flex-1 font-mono uppercase">
                      reject
                    </Button>
                  </>
                )}
                {p.status === "approved" && (
                  <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "suspended" })} className="flex-1 font-mono uppercase">
                    suspend
                  </Button>
                )}
                {p.status === "suspended" && (
                  <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="flex-1 font-mono uppercase">
                    restore
                  </Button>
                )}
                {busyId === p.id && <LoaderCircle className="h-4 w-4 animate-spin self-center text-ink-soft" aria-label="Saving partner" />}
              </div>
            </Surface>
          </li>
        ))}
      </ul>

      <Table variant="admin" containerClassName="hidden md:block" className="table-fixed font-mono text-xs">
        <colgroup><col className="w-[17%]" /><col className="w-[14%]" /><col className="w-[18%]" /><col className="w-[10%]" /><col className="w-[14%]" /><col className="w-[7%]" /><col className="w-[9%]" /><col className="w-[11%]" /></colgroup>
        <TableHeader>
          <TableRow>
            <TableHead>Business</TableHead>
            <TableHead>Owner</TableHead>
            <TableHead>Worlds</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Rate</TableHead>
            <TableHead className="text-center">Trusted</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 && (
            <TableRow>
              <TableCell colSpan={8} className="px-3 py-8 text-center text-ink-soft">
                no partners in this filter
              </TableCell>
            </TableRow>
          )}
          {visible.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="break-words">
                <p className="font-sans text-sm font-semibold" dir="rtl">{p.businessName}</p>
                <Link href={`/partners/${p.slug}`} className="text-[10px] uppercase tracking-wider text-ink-soft hover:text-brand">
                  /partners/{p.slug}
                </Link>
              </TableCell>
              <TableCell className="break-all text-ink-soft">{p.ownerEmail}</TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  {p.verticals.map((v) => (
                    <Badge key={v.id} variant="muted" size="xs" className="font-mono uppercase">{v.nameEn}</Badge>
                  ))}
                </div>
                <span className="mt-1 block text-[9px] uppercase text-ink-soft">
                  {p.productCount}p · {p.recipeCount}r
                </span>
              </TableCell>
              <TableCell><StatusBadge status={p.status} /></TableCell>
              <TableCell>
                <div className="flex items-center gap-1">
                  <Input
                    inputMode="decimal"
                    aria-label={`commission rate for ${p.slug}`}
                    value={commission[p.id] ?? String(p.commissionRate)}
                    onChange={(e) => setCommission((m) => ({ ...m, [p.id]: e.target.value }))}
                    className="h-8 w-12 min-w-0 bg-cream px-1.5 text-right text-xs"
                  />
                  <span className="text-[9px] text-ink-soft">%</span>
                  <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => saveCommission(p)} className="font-mono uppercase">
                    set
                  </Button>
                </div>
              </TableCell>
              <TableCell className="text-center">
                <div className="flex justify-center">
                  <Switch
                    size="sm"
                    checked={p.isTrusted}
                    disabled={busyId === p.id}
                    aria-label={`toggle trusted for ${p.slug}`}
                    onCheckedChange={(next) => void patch(p.id, { isTrusted: next })}
                  />
                </div>
              </TableCell>
              <TableCell className="text-ink-soft">{p.createdAt.slice(0, 10)}</TableCell>
              <TableCell className="text-right">
                <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                  {p.status === "pending" && (
                    <>
                      <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="font-mono uppercase">
                        approve
                      </Button>
                      <Button type="button" variant="destructive" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "rejected" })} className="font-mono uppercase">
                        reject
                      </Button>
                    </>
                  )}
                  {p.status === "approved" && (
                    <Button type="button" variant="outline" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "suspended" })} className="font-mono uppercase">
                      suspend
                    </Button>
                  )}
                  {p.status === "suspended" && (
                    <Button type="button" variant="success" size="xs" disabled={busyId === p.id} onClick={() => void patch(p.id, { status: "approved" })} className="font-mono uppercase">
                      restore
                    </Button>
                  )}
                  {busyId === p.id && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <AdminListPagination page={safePage} pageSize={pageSize} total={filtered.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
    </div>
  );
}
