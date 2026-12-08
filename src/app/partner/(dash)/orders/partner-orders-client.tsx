"use client";

import { useMemo, useState } from "react";
import { Banknote, CheckCircle2, LoaderCircle, MapPin, PackageCheck, Phone, Truck } from "lucide-react";
import type { PartnerSettlementSummary } from "@/lib/repositories/partner-settlements";
import type {
  PartnerFulfillmentView,
  PartnerSalesSummary,
} from "@/lib/repositories/shop-fulfillments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const FILTERS = ["ALL", "PAID", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED"] as const;
type FilterKey = (typeof FILTERS)[number];

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  PAID: { label: "پرداخت‌شده · PAID", cls: "bg-mustard text-ink-on-accent" },
  PREPARING: { label: "در حال آماده‌سازی · PREPARING", cls: "bg-brand text-surface" },
  SHIPPED: { label: "ارسال‌شده · SHIPPED", cls: "bg-leaf-deep text-surface" },
  DELIVERED: { label: "تحویل‌داده‌شده · DELIVERED", cls: "bg-ink text-cream" },
  CANCELLED: { label: "لغوشده · CANCELLED", cls: "bg-surface-dim text-ink-soft" },
};

function fmtToman(raw: string): string {
  try {
    return BigInt(raw).toLocaleString("en-US");
  } catch {
    return raw;
  }
}

function shippingLabel(method: string | null, mode: string | null): string {
  if (method === "tipax" || mode === "cod") return "تیپاکس (پس‌کرایه) · Tipax COD";
  if (method === "pishtaz") return "پست پیشتاز · Iran Post Pishtaz";
  return method ?? "—";
}

export function PartnerOrdersClient({
  businessName,
  initialOrders,
  initialSummary,
  settlementSummary = null,
}: {
  businessName: string;
  initialOrders: PartnerFulfillmentView[];
  initialSummary: PartnerSalesSummary;
  settlementSummary?: PartnerSettlementSummary | null;
}) {
  const { toast } = useToast();
  const [orders, setOrders] = useState<PartnerFulfillmentView[]>(initialOrders);
  const [summary, setSummary] = useState<PartnerSalesSummary>(initialSummary);
  const [filter, setFilter] = useState<FilterKey>("ALL");
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(
    () => (filter === "ALL" ? orders : orders.filter((order) => order.status === filter)),
    [orders, filter],
  );

  async function refreshAll() {
    const res = await fetch("/api/partner/orders", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as {
      orders: PartnerFulfillmentView[];
      summary: PartnerSalesSummary;
    };
    setOrders(data.orders);
    setSummary(data.summary);
  }

  async function advanceStatus(
    order: PartnerFulfillmentView,
    nextStatus: "PREPARING" | "SHIPPED" | "DELIVERED",
  ) {
    const draft = (trackingDraft[order.id] ?? order.trackingCode ?? "").trim();
    if (nextStatus === "SHIPPED" && draft.length < 4) {
      toast({
        title: "کد رهگیری الزامی است · Tracking code required",
        description: "برای ثبت ارسال، حداقل ۴ کاراکتر کد رهگیری پستی یا تیپاکس وارد کنید.",
        variant: "destructive",
      });
      return;
    }

    setBusyId(order.id);
    try {
      const res = await fetch(`/api/partner/orders/${encodeURIComponent(order.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(nextStatus === "SHIPPED" ? { trackingCode: draft } : {}),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        order?: PartnerFulfillmentView;
        error?: string;
      };
      if (!res.ok || !payload.order) {
        toast({
          title: "خطا در به‌روزرسانی سفارش",
          description: payload.error ?? String(res.status),
          variant: "destructive",
        });
        return;
      }
      setOrders((prev) => prev.map((row) => (row.id === order.id ? payload.order! : row)));
      await refreshAll();
      toast({
        title: "وضعیت سفارش به‌روزرسانی شد ✓",
        description: `${order.orderRef} → ${nextStatus}`,
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6" dir="ltr">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-brand-deep">
            PARTNER FULFILLMENT · ارسال سفارش
          </p>
          <h1 dir="rtl" className="mt-1 font-display text-2xl font-bold">
            سفارش‌های {businessName}
          </h1>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void refreshAll()} className="font-mono text-[10px] uppercase">
          Refresh · بروزرسانی
        </Button>
      </div>

      {/* KPI summary */}
      <section aria-label="Sales summary" className="mt-6 grid gap-3 sm:grid-cols-4">
        <div className="surface-raised p-4">
          <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
            سفارش‌های پرداخت‌شده · Paid
          </p>
          <p className="mt-1 font-display text-2xl font-bold">{summary.totalOrders}</p>
        </div>
        <div className="surface-raised p-4">
          <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
            در انتظار ارسال · To Ship
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-brand-deep">
            {summary.pendingFulfillmentCount}
          </p>
        </div>
        <div className="surface-raised p-4">
          <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-ink-soft">
            فروش ناخالص · Gross (T)
          </p>
          <p className="mt-1 font-mono text-lg font-bold">{fmtToman(summary.grossSalesToman)}</p>
        </div>
        <div className="surface-raised bg-cream p-4">
          <p className="font-mono text-[9px] font-bold uppercase tracking-widest text-leaf-deep">
            خالص دریافتی · Net Payout (T)
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-leaf-deep">
            {fmtToman(summary.netPayoutToman)}
          </p>
        </div>
      </section>

      {/* Read-only Settlement Status banner */}
      {settlementSummary && (
        <section
          aria-label="وضعیت تسویه حساب · Settlement status"
          className="mt-4 rounded-base border-2 border-border bg-surface p-4 shadow-hard-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-leaf-deep" aria-hidden />
              <h2 dir="rtl" className="font-display text-sm font-bold text-ink">
                وضعیت تسویه حساب · Settlement Status
              </h2>
            </div>
            <span className="font-mono text-[10px] text-ink-soft">
              IBAN: {settlementSummary.iban || "—"}
            </span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <div className="rounded-base border border-line bg-cream px-3 py-2">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                در انتظار تسویه · Pending Payout
              </p>
              <p className="mt-1 font-mono text-base font-bold text-brand-deep">
                {fmtToman(settlementSummary.unsettledNetToman)} T
              </p>
              <p className="font-mono text-[10px] text-ink-soft">
                {settlementSummary.unsettledCount} orders
              </p>
            </div>
            <div className="rounded-base border border-line bg-cream px-3 py-2">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                تسویه‌شده · Settled Payout
              </p>
              <p className="mt-1 font-mono text-base font-bold text-leaf-deep">
                {fmtToman(settlementSummary.settledNetToman)} T
              </p>
              <p className="font-mono text-[10px] text-ink-soft">
                {settlementSummary.settledCount} orders
              </p>
            </div>
            <div className="rounded-base border border-line bg-cream px-3 py-2">
              <p className="font-mono text-[9px] font-bold uppercase tracking-wider text-ink-soft">
                آخرین واریز · Latest Batch
              </p>
              {settlementSummary.history[0] ? (
                <>
                  <p className="mt-1 truncate font-mono text-xs font-bold text-ink">
                    {settlementSummary.history[0].referenceCode}
                  </p>
                  <p className="font-mono text-[10px] text-ink-soft">
                    {settlementSummary.history[0].settledAt.slice(0, 10)} ·{" "}
                    {fmtToman(settlementSummary.history[0].totalNet)} T
                  </p>
                </>
              ) : (
                <p className="mt-1 font-mono text-xs text-ink-soft">—</p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Filter pills */}
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter partner orders">
        {FILTERS.map((key) => (
          <Button
            key={key}
            type="button"
            size="sm"
            variant={filter === key ? "mustard" : "outline"}
            onClick={() => setFilter(key)}
            className="font-mono text-[10px] uppercase"
          >
            {key}
          </Button>
        ))}
      </div>

      {/* Orders list */}
      <div className="mt-5 space-y-4">
        {visible.length === 0 ? (
          <div className="border-2 border-dashed border-line bg-surface-dim p-8 text-center">
            <Truck className="mx-auto h-7 w-7 text-ink-soft" aria-hidden />
            <p className="mt-2 text-sm font-semibold">
              هنوز سفارشی در این وضعیت ثبت نشده است.
            </p>
            <p className="font-mono text-[10px] uppercase tracking-wider text-ink-soft">
              No orders in this status yet
            </p>
          </div>
        ) : (
          visible.map((order) => {
            const badge = STATUS_BADGE[order.status] ?? STATUS_BADGE.PAID;
            const trackingValue = trackingDraft[order.id] ?? order.trackingCode ?? "";
            const isBusy = busyId === order.id;
            return (
              <article key={order.id} className="surface-raised p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
                  <div>
                    <p className="font-mono text-xs font-bold text-ink">{order.orderRef}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-ink-soft">
                      {new Date(order.createdAt).toLocaleString("en-US")} ·{" "}
                      <span dir="rtl">{shippingLabel(order.shippingMethod, order.shippingPaymentMode)}</span>
                    </p>
                  </div>
                  <Badge className={cn("font-mono text-[10px] uppercase", badge.cls)}>
                    {badge.label}
                  </Badge>
                </div>

                {/* Recipient & Shipping Address */}
                <div dir="rtl" className="mt-3 grid gap-2 border-b border-dashed border-line pb-3 text-xs sm:grid-cols-2">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" aria-hidden />
                    <div>
                      <p className="font-bold">{order.recipientName ?? "—"}</p>
                      <p className="mt-0.5 text-ink-soft">
                        {order.province}، {order.city} — {order.addressLine}
                      </p>
                      <p dir="ltr" className="mt-0.5 text-right font-mono text-[11px] text-ink-soft">
                        Postal: {order.postalCode ?? "—"}
                      </p>
                      {order.deliveryNote && (
                        <p className="mt-1 text-ink-soft">توضیحات: {order.deliveryNote}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-2 sm:justify-end">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-ink-soft" aria-hidden />
                    <span dir="ltr" className="font-mono font-bold">
                      {order.recipientPhone ?? "—"}
                    </span>
                  </div>
                </div>

                {/* Items */}
                <ul className="mt-3 space-y-1.5">
                  {order.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-cream px-3 py-2 text-xs"
                    >
                      <span dir="rtl" className="font-semibold">
                        {item.productNameFa}
                        {item.variantNameFa ? ` (${item.variantNameFa})` : ""} × {item.quantity}
                      </span>
                      <span className="font-mono font-bold">
                        {fmtToman(item.lineTotalAmountToman)} T
                      </span>
                    </li>
                  ))}
                </ul>

                {/* Financial breakdown + Actions */}
                <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t-2 border-line pt-3">
                  <div className="font-mono text-[11px] text-ink-soft">
                    <span>Gross: <strong className="text-ink">{fmtToman(order.subtotalAmountToman)} T</strong></span>
                    <span className="mx-2">·</span>
                    <span>Fee ({order.commissionRate}%): {fmtToman(order.commissionAmountToman)} T</span>
                    <span className="mx-2">·</span>
                    <span className="text-leaf-deep">
                      Net Payout: <strong>{fmtToman(order.payoutAmountToman)} T</strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(order.status === "PAID" || order.status === "PREPARING") && (
                      <>
                        <Input
                          value={trackingValue}
                          onChange={(e) =>
                            setTrackingDraft((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          placeholder="Tracking code · کد رهگیری"
                          aria-label={`Tracking code for ${order.orderRef}`}
                          className="h-9 w-52 bg-cream font-mono text-xs"
                        />
                        {order.status === "PAID" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => void advanceStatus(order, "PREPARING")}
                            className="font-mono text-[10px] uppercase"
                          >
                            {isBusy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                            <PackageCheck className="h-3.5 w-3.5" aria-hidden />
                            آماده‌سازی · Prepare
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="mustard"
                          disabled={isBusy}
                          onClick={() => void advanceStatus(order, "SHIPPED")}
                          className="font-mono text-[10px] uppercase"
                        >
                          {isBusy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                          <Truck className="h-3.5 w-3.5" aria-hidden />
                          ثبت ارسال · Ship
                        </Button>
                      </>
                    )}

                    {order.status === "SHIPPED" && (
                      <>
                        <span className="border border-line bg-cream px-2 py-1 font-mono text-[11px] font-bold">
                          Tracking: {order.trackingCode ?? "—"}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="success"
                          disabled={isBusy}
                          onClick={() => void advanceStatus(order, "DELIVERED")}
                          className="font-mono text-[10px] uppercase"
                        >
                          {isBusy && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                          تحویل شد · Delivered
                        </Button>
                      </>
                    )}

                    {order.status === "DELIVERED" && (
                      <span className="font-mono text-[11px] font-bold text-leaf-deep">
                        Tracking: {order.trackingCode ?? "—"} · Delivered
                      </span>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
