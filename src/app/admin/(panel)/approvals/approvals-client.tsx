"use client";

/**
 * PHASE 3A — approvals queue client: Products | Recipes tabs, thumbnail +
 * partner + date rows, approve/reject via PUT /api/admin/approvals/[type]/[id].
 */

import { useState } from "react";
import Link from "next/link";
import { LoaderCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminEmptyState } from "@/components/admin/admin-ui";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type ApprovalRow = {
  id: string;
  nameFa: string;
  nameEn: string;
  slug: string;
  image: string | null;
  priceFa: string | null;
  partnerName: string;
  createdAt: string;
};

export function ApprovalsClient({
  products,
  recipes,
}: {
  products: ApprovalRow[];
  recipes: ApprovalRow[];
}) {
  const { toast } = useToast();
  const [tab, setTab] = useState<"products" | "recipes">("products");
  const [rows, setRows] = useState<{ products: ApprovalRow[]; recipes: ApprovalRow[] }>({ products, recipes });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = rows[tab];
  const safePage = Math.min(page, Math.max(1, Math.ceil(list.length / pageSize)));
  const visible = sliceAdminPage(list, safePage, pageSize);

  async function decide(id: string, approvalStatus: "approved" | "rejected") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/approvals/${tab}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ approvalStatus }),
      });
      if (res.ok) {
        setRows((prev) => ({ ...prev, [tab]: prev[tab].filter((r) => r.id !== id) }));
        window.dispatchEvent(new Event("byte:approvals-updated"));
        toast({
          title: approvalStatus === "approved" ? "Approved — now public" : "Rejected — hidden",
        });
      } else {
        toast({ title: "Action failed", variant: "destructive" });
      }
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3" data-number-locale="latin">
      <Tabs value={tab} onValueChange={(value) => { setPage(1); setTab(value as "products" | "recipes"); }}>
        <TabsList>
          {(["products", "recipes"] as const).map((t) => (
            <TabsTrigger key={t} value={t} className="gap-1.5 font-mono text-[11px] uppercase tracking-widest">
              {t}
              <Badge variant={tab === t ? "default" : "muted"} size="xs">
                {rows[t].length}
              </Badge>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <AdminListPagination page={safePage} pageSize={pageSize} total={list.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      {list.length === 0 ? (
        <AdminEmptyState message="No products or recipes are waiting for approval." />
      ) : (
        <Surface variant="raised" className="overflow-hidden">
          <ul className="divide-y-2 divide-line">
            {visible.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {row.image ? (
                  <img src={row.image} alt="" loading="lazy" decoding="async" className="h-12 w-12 rounded-base border-2 border-border object-cover" />
                ) : (
                  <span aria-hidden className="h-12 w-12 rounded-base border-2 border-dashed border-line bg-cream" />
                )}
                <div className="min-w-0 flex-1">
                  <p dir="rtl" className="truncate text-sm font-semibold">{row.nameFa}</p>
                  <p dir="ltr" className="truncate font-mono text-[10px] uppercase tracking-wider text-ink-soft">
                    {row.nameEn} · {row.slug}
                    {row.priceFa ? ` · ${row.priceFa}` : ""}
                  </p>
                </div>
                <Badge variant="brand" size="xs" className="font-mono uppercase tracking-wider">
                  by {row.partnerName}
                </Badge>
                <span className="font-mono text-[10px] text-ink-soft">{row.createdAt.slice(0, 10)}</span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    size="xs"
                    variant="success"
                    disabled={busyId === row.id}
                    onClick={() => void decide(row.id, "approved")}
                    className="font-mono uppercase"
                  >
                    approve
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="destructive"
                    disabled={busyId === row.id}
                    onClick={() => void decide(row.id, "rejected")}
                    className="font-mono uppercase"
                  >
                    reject
                  </Button>
                  {busyId === row.id && <LoaderCircle className="h-3.5 w-3.5 animate-spin text-ink-soft" aria-hidden />}
                </div>
              </li>
            ))}
          </ul>
        </Surface>
      )}

      <AdminListPagination page={safePage} pageSize={pageSize} total={list.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />

      <p className="font-mono text-[10px] text-ink-soft">
        tip: approved items appear on <Link href="/shop" className="underline">/shop</Link> and{" "}
        <Link href="/recipes" className="underline">/recipes</Link> immediately (revalidate sweep already ran).
      </p>
    </div>
  );
}
