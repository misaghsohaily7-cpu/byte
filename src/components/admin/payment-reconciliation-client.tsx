"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";
import type { PaymentReconciliationQueueRow } from "@/lib/repositories/payments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Surface } from "@/components/ui/surface";
import { AdminEmptyState, AdminErrorCard, AdminLoadingCard } from "@/components/admin/admin-ui";
import { AdminListPagination, sliceAdminPage } from "@/components/admin/admin-list-pagination";

type Payload = { payments: PaymentReconciliationQueueRow[] };

function formatDate(value: string | null): string {
  return value ? new Date(value).toLocaleString("en-US") : "—";
}

export function PaymentReconciliationClient() {
  const [payments, setPayments] = useState<PaymentReconciliationQueueRow[] | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const safePage = Math.min(page, Math.max(1, Math.ceil((payments?.length ?? 0) / pageSize)));

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/payments/reconciliation", { cache: "no-store" });
    if (!response.ok) throw new Error("queue_unavailable");
    const payload = await response.json() as Payload;
    setPayments(payload.payments);
    setError(false);
  }, []);

  useEffect(() => {
    let alive = true;
    void fetch("/api/admin/payments/reconciliation", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("queue_unavailable");
        return await response.json() as Payload;
      })
      .then((payload) => { if (alive) setPayments(payload.payments); })
      .catch(() => { if (alive) setError(true); });
    return () => { alive = false; };
  }, []);

  const retry = async (row: PaymentReconciliationQueueRow) => {
    setBusy(row.orderRef);
    try {
      const response = await fetch("/api/admin/payments/reconciliation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderRef: row.orderRef }),
      });
      if (!response.ok) throw new Error("retry_unavailable");
      await load();
    } catch {
      setError(true);
      await load().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="space-y-4" data-number-locale="latin">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-line pb-3">
        <div>
          <h2 className="font-mono text-sm font-bold uppercase tracking-widest">Unresolved checkouts</h2>
          <p className="mt-1 text-xs text-ink-soft">Pending payments are not treated as successful. Retries verify against the saved server-side amount.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load().catch(() => setError(true))} className="gap-1.5 font-mono text-xs uppercase">
          <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
        </Button>
      </div>

      {error && (
        <AdminErrorCard
          message="Could not refresh the reconciliation queue. Try again."
          onRetry={() => void load().catch(() => setError(true))}
        />
      )}
      {payments === null ? (
        <AdminLoadingCard label="Loading queue…" />
      ) : payments.length === 0 ? (
        <AdminEmptyState message="No unresolved checkouts." />
      ) : (
        <>
          <AdminListPagination page={safePage} pageSize={pageSize} total={payments.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
          <ul className="space-y-3">
            {sliceAdminPage(payments, safePage, pageSize).map((row) => {
              const retryDisabled = busy !== null || row.isBeingChecked || !row.hasGatewayReference || row.reconciliationAttempts >= 8;
              return (
                <li key={row.orderRef}>
                  <Surface variant="raised" className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p dir="ltr" className="break-all font-mono text-xs font-bold">{row.orderRef}</p>
                          <Badge variant="muted" size="xs" className="font-mono uppercase">{row.provider}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-ink-soft">{row.user.email} · {row.planNameEn ?? row.planNameFa ?? "Unknown plan"}</p>
                        <p className="mt-2 font-mono text-[11px] text-ink-soft">
                          {row.amount.toLocaleString("en-US")} {row.currency} · Created {formatDate(row.createdAt)} · Attempts {row.reconciliationAttempts}/8
                        </p>
                        <p className="mt-1 font-mono text-[11px] text-ink-soft">
                          {row.reconciliationError ? `Status: ${row.reconciliationError}` : "Status: waiting for verification"}
                          {row.nextAttemptAt ? ` · Retry after ${formatDate(row.nextAttemptAt)}` : ""}
                        </p>
                        {!row.hasGatewayReference && (
                          <p className="mt-2 flex items-center gap-1 text-xs font-bold text-brand-deep"><ShieldAlert className="h-4 w-4" aria-hidden />Gateway reference is missing; automatic retry is unsafe.</p>
                        )}
                        {row.reconciliationAttempts >= 8 && <p className="mt-2 text-xs font-bold text-brand-deep">Retry limit reached; investigate with the provider before further action.</p>}
                      </div>
                      {row.hasGatewayReference && row.reconciliationAttempts < 8 && (
                        <Button size="sm" disabled={retryDisabled} onClick={() => void retry(row)} className="gap-1.5 font-mono text-xs uppercase">
                          <RefreshCw className="h-4 w-4" aria-hidden />{busy === row.orderRef ? "Checking…" : "Verify again"}
                        </Button>
                      )}
                    </div>
                  </Surface>
                </li>
              );
            })}
          </ul>
          <AdminListPagination page={safePage} pageSize={pageSize} total={payments.length} onPageChange={setPage} onPageSizeChange={(size) => { setPage(1); setPageSize(size); }} />
        </>
      )}
    </section>
  );
}
