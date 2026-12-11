"use client";

import { useCallback, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  LoaderCircle,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  RefreshCw,
  Store,
  Truck,
} from "lucide-react";
import type {
  AdminShopOrderFilter,
  AdminShopOrderFulfillmentView,
  AdminShopOrdersSummary,
  AdminShopOrderView,
} from "@/lib/repositories/shop-fulfillments";
import {
  AdminEmptyState,
  AdminErrorCard,
  AdminFilterBar,
} from "@/components/admin/admin-ui";
import {
  AdminListPagination,
  sliceAdminPage,
} from "@/components/admin/admin-list-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Surface } from "@/components/ui/surface";
import { useToast } from "@/hooks/use-toast";
import { useAdminLang } from "@/lib/admin/use-admin-lang";
import { cn } from "@/lib/utils";

const FILTER_TABS: ReadonlyArray<{
  key: AdminShopOrderFilter;
  labelFa: string;
  labelEn: string;
}> = [
  { key: "first_party", labelFa: "سفارش‌های مستقیم بایت", labelEn: "BYTE Direct Orders" },
  { key: "all", labelFa: "همه سفارش‌ها", labelEn: "All Orders" },
  { key: "ops_review", labelFa: "نیازمند بررسی", labelEn: "Ops Review" },
];

const CARRIER_PRESETS: ReadonlyArray<{
  value: string;
  labelFa: string;
  labelEn: string;
}> = [
  { value: "pishtaz", labelFa: "پست پیشتاز", labelEn: "Iran Post Pishtaz" },
  { value: "tipax", labelFa: "تیپاکس", labelEn: "Tipax" },
  { value: "courier", labelFa: "پیک شهری", labelEn: "Local Courier" },
];

function fulfillmentBadgeConfig(
  status: string,
  text: (fa: string, en: string) => string,
): { label: string; cls: string } {
  switch (status) {
    case "PAID":
      return {
        label: text("پرداخت‌شده", "PAID"),
        cls: "bg-mustard text-ink-on-accent",
      };
    case "PREPARING":
      return {
        label: text("در حال آماده‌سازی", "PREPARING"),
        cls: "bg-brand text-surface",
      };
    case "SHIPPED":
      return {
        label: text("ارسال‌شده", "SHIPPED"),
        cls: "bg-leaf-deep text-surface",
      };
    case "DELIVERED":
      return {
        label: text("تحویل‌داده‌شده", "DELIVERED"),
        cls: "bg-ink text-cream",
      };
    case "CANCELLED":
      return {
        label: text("لغوشده", "CANCELLED"),
        cls: "bg-surface-dim text-ink-soft",
      };
    default:
      return {
        label: text("در انتظار پرداخت", "PENDING"),
        cls: "bg-surface-dim text-ink-soft",
      };
  }
}

function orderStatusLabel(
  status: string,
  text: (fa: string, en: string) => string,
): string {
  switch (status) {
    case "AWAITING_PAYMENT":
      return text("در انتظار پرداخت", "Awaiting Payment");
    case "CONFIRMED":
      return text("تأییدشده", "Confirmed");
    case "PROCESSING":
      return text("در حال پردازش", "Processing");
    case "SHIPPED":
      return text("ارسال‌شده", "Shipped");
    case "DELIVERED":
      return text("تحویل‌داده‌شده", "Delivered");
    case "CANCELLED":
      return text("لغوشده", "Cancelled");
    case "RETURN_REQUESTED":
      return text("درخواست مرجوعی", "Return Requested");
    case "RETURNED":
      return text("مرجوع‌شده", "Returned");
    default:
      return status;
  }
}

function shippingMethodLabel(
  method: string | null,
  mode: string | null,
  text: (fa: string, en: string) => string,
): string {
  if (method === "tipax" || mode === "cod") {
    return text("تیپاکس (پس‌کرایه)", "Tipax (COD)");
  }
  if (method === "pishtaz") {
    return text("پست پیشتاز", "Iran Post Pishtaz");
  }
  if (method === "courier") {
    return text("پیک شهری", "Local Courier");
  }
  return method ?? "—";
}

function formatToman(raw: string | null, num: (v: string | number) => string): string {
  if (!raw) return "—";
  const grouped = raw.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return num(grouped);
}

export function AdminOrdersClient({
  initialOrders,
  initialSummary,
  initialFilter = "first_party",
}: {
  initialOrders: AdminShopOrderView[];
  initialSummary: AdminShopOrdersSummary;
  initialFilter?: AdminShopOrderFilter;
}) {
  const { dir, isFa, text, num } = useAdminLang();
  const { toast } = useToast();

  const [orders, setOrders] = useState<AdminShopOrderView[]>(initialOrders);
  const [summary, setSummary] = useState<AdminShopOrdersSummary>(initialSummary);
  const [filter, setFilter] = useState<AdminShopOrderFilter>(initialFilter);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [carrierDraft, setCarrierDraft] = useState<Record<string, string>>({});
  const [busyFulfillmentId, setBusyFulfillmentId] = useState<string | null>(null);

  const fetchOrders = useCallback(
    async (targetFilter: AdminShopOrderFilter) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/admin/orders?filter=${encodeURIComponent(targetFilter)}&limit=100`,
          { cache: "no-store" },
        );
        if (!res.ok) throw new Error("orders_load_failed");
        const payload = (await res.json()) as {
          orders: AdminShopOrderView[];
          summary: AdminShopOrdersSummary;
        };
        setOrders(payload.orders);
        setSummary(payload.summary);
      } catch {
        setError(
          text(
            "بارگذاری لیست سفارش‌ها ناموفق بود. لطفاً دوباره تلاش کنید.",
            "Could not load orders. Please try again.",
          ),
        );
      } finally {
        setLoading(false);
      }
    },
    [text],
  );

  const handleFilterChange = (nextFilter: AdminShopOrderFilter) => {
    setFilter(nextFilter);
    setPage(1);
    void fetchOrders(nextFilter);
  };

  const advanceFulfillment = async (
    order: AdminShopOrderView,
    fulfillment: AdminShopOrderFulfillmentView,
    nextStatus: "PREPARING" | "SHIPPED" | "DELIVERED",
  ) => {
    const tracking = (trackingDraft[fulfillment.id] ?? fulfillment.trackingCode ?? "").trim();
    const carrier = (
      carrierDraft[fulfillment.id] ??
      fulfillment.carrier ??
      order.shippingMethod ??
      "pishtaz"
    ).trim();

    if (nextStatus === "SHIPPED" && tracking.length < 4) {
      toast({
        title: text("کد رهگیری الزامی است", "Tracking code required"),
        description: text(
          "برای ثبت ارسال و پیامک به خریدار، حداقل ۴ کاراکتر کد رهگیری وارد کنید.",
          "Enter at least 4 characters for the tracking code before marking shipped.",
        ),
        variant: "destructive",
      });
      return;
    }

    setBusyFulfillmentId(fulfillment.id);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(fulfillment.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          ...(nextStatus === "SHIPPED"
            ? { trackingCode: tracking, carrier: carrier || null }
            : {}),
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        fulfillment?: { id: string; status: string };
        error?: string;
      };
      if (!res.ok || !payload.fulfillment) {
        toast({
          title: text("خطا در به‌روزرسانی سفارش", "Failed to update fulfillment"),
          description: payload.error ?? String(res.status),
          variant: "destructive",
        });
        return;
      }

      toast({
        title: text("وضعیت ارسال به‌روزرسانی شد", "Fulfillment updated"),
        description:
          nextStatus === "SHIPPED"
            ? text(
                `سفارش ${order.orderRef} ارسال شد و پیامک کد رهگیری در صف ارسال قرار گرفت.`,
                `${order.orderRef} marked shipped and buyer SMS queued.`,
              )
            : `${order.orderRef} → ${nextStatus}`,
      });
      await fetchOrders(filter);
    } finally {
      setBusyFulfillmentId(null);
    }
  };

  const safePage = Math.min(page, Math.max(1, Math.ceil(orders.length / pageSize)));
  const pagedOrders = sliceAdminPage(orders, safePage, pageSize);

  return (
    <div dir={dir} className="space-y-5">
      {/* KPI cards */}
      <section
        aria-label={text("آمار سفارش‌ها", "Orders summary")}
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Surface variant="raised" className="p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
            {text("کل سفارش‌ها", "Total Orders")}
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-ink">
            {num(summary.totalOrders)}
          </p>
        </Surface>

        <Surface variant="raised" className="p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-deep">
            {text("آماده ارسال مستقیم", "Ready Direct Ship")}
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-brand-deep">
            {num(summary.readyFirstPartyCount)}
          </p>
        </Surface>

        <Surface variant="raised" className="p-4">
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-leaf-deep">
            {text("ارسال‌شده", "Shipped")}
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-leaf-deep">
            {num(summary.shippedCount)}
          </p>
        </Surface>

        <Surface
          variant="raised"
          className={cn("p-4", summary.opsReviewCount > 0 && "border-brand-deep bg-brand/5")}
        >
          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-brand-deep">
            {text("نیازمند بررسی", "Ops Review")}
          </p>
          <p className="mt-1 font-display text-2xl font-bold text-brand-deep">
            {num(summary.opsReviewCount)}
          </p>
        </Surface>
      </section>

      {/* Filter tabs + Refresh */}
      <AdminFilterBar className="justify-between">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label={text("فیلتر سفارش‌ها", "Order filters")}
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.key;
            return (
              <Button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                size="sm"
                variant={active ? "mustard" : "outline"}
                onClick={() => handleFilterChange(tab.key)}
                className={cn(isFa ? "font-body text-xs" : "font-mono text-[11px] uppercase")}
              >
                {text(tab.labelFa, tab.labelEn)}
                {tab.key === "ops_review" && summary.opsReviewCount > 0 && (
                  <span className="ms-1.5 rounded-full bg-brand-deep px-1.5 py-0.5 font-mono text-[10px] text-surface">
                    {num(summary.opsReviewCount)}
                  </span>
                )}
              </Button>
            );
          })}
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => void fetchOrders(filter)}
          className="gap-1.5"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden />
          {text("بروزرسانی", "Refresh")}
        </Button>
      </AdminFilterBar>

      {error && <AdminErrorCard message={error} onRetry={() => void fetchOrders(filter)} />}

      {orders.length === 0 ? (
        <AdminEmptyState
          icon={<Truck className="h-7 w-7" aria-hidden />}
          message={text(
            "سفارشی در این فیلتر یافت نشد.",
            "No orders match the selected filter.",
          )}
        />
      ) : (
        <div className="space-y-4">
          <AdminListPagination
            page={safePage}
            pageSize={pageSize}
            total={orders.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPage(1);
              setPageSize(size);
            }}
          />

          {pagedOrders.map((order) => (
            <Surface
              key={order.id}
              variant="raised"
              className={cn(
                "space-y-4 p-4 sm:p-5",
                order.opsReview && "border-brand-deep",
              )}
            >
              {/* Order header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-line pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span dir="ltr" className="font-mono text-xs font-bold text-ink">
                      {order.orderRef}
                    </span>
                    <Badge variant="muted" size="xs">
                      {orderStatusLabel(order.status, text)}
                    </Badge>
                    <Badge
                      variant={order.paymentStatus === "PAID" ? "success" : "neutral"}
                      size="xs"
                      data-number-locale="latin"
                    >
                      {order.paymentStatus}
                    </Badge>
                    {order.opsReview && (
                      <Badge variant="default" size="xs" className="bg-brand-deep text-surface">
                        <AlertTriangle className="me-1 h-3 w-3" aria-hidden />
                        {text("نیازمند بررسی", "Ops Review")}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-ink-soft">
                    <span dir="ltr" className="font-mono text-[11px]">
                      {new Date(order.createdAt).toLocaleString(isFa ? "fa-IR" : "en-US")}
                    </span>
                    {order.customerEmail && (
                      <>
                        {" · "}
                        <span dir="ltr" className="font-mono text-[11px]">
                          {order.customerEmail}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <div className="text-end">
                  <p className="font-mono text-[10px] uppercase text-ink-soft">
                    {text("جمع کل سفارش", "Order Total")}
                  </p>
                  <p className="font-display text-base font-bold text-ink">
                    {formatToman(order.totalAmountToman ?? order.subtotalAmountToman, num)}{" "}
                    <span className="text-xs font-normal text-ink-soft">
                      {text("تومان", "T")}
                    </span>
                  </p>
                </div>
              </div>

              {/* Ops review alert */}
              {order.opsReview && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-base border border-brand-deep bg-brand/10 px-3 py-2 text-xs text-brand-deep"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <div className="space-y-0.5">
                    <p className="font-bold">
                      {text(
                        "این سفارش نیازمند بررسی اپراتور است.",
                        "This order requires manual operations review.",
                      )}
                    </p>
                    {order.reconciliationErrors.length > 0 && (
                      <p dir="ltr" className="font-mono text-[11px]">
                        {order.reconciliationErrors.join(" · ")}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* Recipient shipping card */}
              <div className="grid gap-3 rounded-base border border-dashed border-line bg-cream/60 p-3 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-deep" aria-hidden />
                  <div className="space-y-0.5">
                    <p className="font-bold text-ink">{order.recipientName ?? "—"}</p>
                    <p className="text-ink-soft">
                      {[order.province, order.city].filter(Boolean).join("، ")}
                      {order.addressLine ? ` — ${order.addressLine}` : ""}
                    </p>
                    <p className="text-ink-soft">
                      {text("کد پستی:", "Postal:")}{" "}
                      <span dir="ltr" className="font-mono text-[11px]">
                        {order.postalCode ?? "—"}
                      </span>
                    </p>
                    {order.deliveryNote && (
                      <p className="pt-1 text-ink-soft">
                        {text("یادداشت:", "Note:")} {order.deliveryNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1 sm:text-end">
                  <div className="inline-flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-ink-soft" aria-hidden />
                    <span dir="ltr" className="font-mono font-bold text-ink">
                      {order.recipientPhone ?? "—"}
                    </span>
                  </div>
                  <p className="text-ink-soft">
                    {text("روش ارسال:", "Shipping:")}{" "}
                    <span className="font-semibold text-ink">
                      {shippingMethodLabel(order.shippingMethod, order.shippingPaymentMode, text)}
                    </span>
                  </p>
                  {order.shippingAmountToman && (
                    <p className="text-ink-soft">
                      {text("هزینه ارسال:", "Shipping fee:")}{" "}
                      <span className="font-mono">
                        {formatToman(order.shippingAmountToman, num)} {text("تومان", "T")}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              {/* Order items list */}
              <div>
                <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                  <Package className="h-3.5 w-3.5" aria-hidden />
                  {text("اقلام سفارش", "Order Items")} ({num(order.items.length)})
                </p>
                <ul className="space-y-1.5">
                  {order.items.map((item) => {
                    const name = isFa ? item.productNameFa : item.productNameEn || item.productNameFa;
                    const variant = isFa
                      ? item.variantNameFa
                      : item.variantNameEn || item.variantNameFa;
                    return (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-base bg-surface-dim/60 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-ink">
                          {name}
                          {variant ? ` (${variant})` : ""} × {num(item.quantity)}
                        </span>
                        <span className="font-mono font-bold text-ink">
                          {formatToman(item.lineTotalAmountToman, num)} {text("تومان", "T")}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {/* Fulfillments */}
              <div className="space-y-3 border-t-2 border-line pt-3">
                {order.fulfillments.map((fulfillment) => {
                  const badge = fulfillmentBadgeConfig(fulfillment.status, text);
                  const isBusy = busyFulfillmentId === fulfillment.id;
                  const trackingValue =
                    trackingDraft[fulfillment.id] ?? fulfillment.trackingCode ?? "";
                  const carrierValue =
                    carrierDraft[fulfillment.id] ??
                    fulfillment.carrier ??
                    order.shippingMethod ??
                    "pishtaz";

                  return (
                    <div
                      key={fulfillment.id}
                      className={cn(
                        "rounded-base border p-3",
                        fulfillment.isFirstParty
                          ? "border-line bg-surface"
                          : "border-dashed border-line bg-surface-dim/40",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Store className="h-4 w-4 text-ink-soft" aria-hidden />
                          <span className="text-xs font-bold text-ink">
                            {fulfillment.isFirstParty
                              ? text("ارسال مستقیم بایت", "BYTE Direct Fulfillment")
                              : text(
                                  `ارسال همکار: ${fulfillment.partnerBusinessName ?? "همکار"}`,
                                  `Partner: ${fulfillment.partnerBusinessName ?? "Partner"}`,
                                )}
                          </span>
                          <Badge className={cn("font-mono text-[10px]", badge.cls)}>
                            {badge.label}
                          </Badge>
                        </div>

                        <span className="font-mono text-xs text-ink-soft">
                          {formatToman(fulfillment.subtotalAmountToman, num)}{" "}
                          {text("تومان", "T")}
                        </span>
                      </div>

                      {/* First-party inline fulfillment controls */}
                      {fulfillment.isFirstParty ? (
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          {(fulfillment.status === "PAID" ||
                            fulfillment.status === "PREPARING") && (
                            <div className="flex flex-wrap items-center gap-2">
                              {fulfillment.status === "PAID" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void advanceFulfillment(order, fulfillment, "PREPARING")
                                  }
                                >
                                  {isBusy ? (
                                    <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
                                  ) : (
                                    <PackageCheck className="h-3.5 w-3.5" aria-hidden />
                                  )}
                                  {text("شروع آماده‌سازی", "Start Preparing")}
                                </Button>
                              )}

                              <select
                                value={carrierValue}
                                onChange={(e) =>
                                  setCarrierDraft((prev) => ({
                                    ...prev,
                                    [fulfillment.id]: e.target.value,
                                  }))
                                }
                                aria-label={text("شیوه ارسال / پیک", "Carrier")}
                                className="h-9 rounded-base border border-line bg-cream px-2 text-xs text-ink"
                              >
                                {CARRIER_PRESETS.map((preset) => (
                                  <option key={preset.value} value={preset.value}>
                                    {text(preset.labelFa, preset.labelEn)}
                                  </option>
                                ))}
                              </select>

                              <Input
                                value={trackingValue}
                                onChange={(e) =>
                                  setTrackingDraft((prev) => ({
                                    ...prev,
                                    [fulfillment.id]: e.target.value,
                                  }))
                                }
                                dir="ltr"
                                placeholder={text("کد رهگیری پستی / پیک", "Tracking code")}
                                aria-label={text(
                                  `کد رهگیری سفارش ${order.orderRef}`,
                                  `Tracking code for ${order.orderRef}`,
                                )}
                                className="h-9 w-52 bg-cream font-mono text-xs"
                              />

                              <Button
                                type="button"
                                size="sm"
                                variant="mustard"
                                disabled={isBusy}
                                onClick={() =>
                                  void advanceFulfillment(order, fulfillment, "SHIPPED")
                                }
                              >
                                {isBusy ? (
                                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
                                ) : (
                                  <Truck className="h-3.5 w-3.5" aria-hidden />
                                )}
                                {text("ثبت ارسال + کدرهگیری و پیک", "Mark Shipped + Tracking")}
                              </Button>
                            </div>
                          )}

                          {fulfillment.status === "SHIPPED" && (
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                dir="ltr"
                                className="rounded-base border border-line bg-cream px-2.5 py-1 font-mono text-xs font-bold"
                              >
                                {fulfillment.carrier ? `${fulfillment.carrier} · ` : ""}
                                {fulfillment.trackingCode ?? "—"}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="success"
                                disabled={isBusy}
                                onClick={() =>
                                  void advanceFulfillment(order, fulfillment, "DELIVERED")
                                }
                              >
                                {isBusy ? (
                                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                                )}
                                {text("تحویل داده شد", "Mark Delivered")}
                              </Button>
                            </div>
                          )}

                          {fulfillment.status === "DELIVERED" && (
                            <p className="text-xs font-semibold text-leaf-deep">
                              {text("تحویل داده شد", "Delivered")}
                              {fulfillment.trackingCode && (
                                <>
                                  {" · "}
                                  <span dir="ltr" className="font-mono">
                                    {fulfillment.trackingCode}
                                  </span>
                                </>
                              )}
                            </p>
                          )}

                          {fulfillment.status === "PENDING_PAYMENT" && (
                            <p className="text-xs text-ink-soft">
                              {text(
                                "پس از تأیید پرداخت، امکان آماده‌سازی و ارسال فعال می‌شود.",
                                "Fulfillment controls unlock after payment confirmation.",
                              )}
                            </p>
                          )}
                        </div>
                      ) : (
                        /* Partner fulfillment read-only info */
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-ink-soft">
                          <span>
                            {text("کد رهگیری:", "Tracking:")}{" "}
                            <strong dir="ltr" className="font-mono text-ink">
                              {fulfillment.trackingCode ?? "—"}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>
                            {text("کمیسیون:", "Commission:")} {num(fulfillment.commissionRate)}%
                          </span>
                          <span>·</span>
                          <span>
                            {text("تسویه همکار:", "Payout:")}{" "}
                            <strong className="font-mono text-leaf-deep">
                              {formatToman(fulfillment.payoutAmountToman, num)}{" "}
                              {text("تومان", "T")}
                            </strong>
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Surface>
          ))}

          <AdminListPagination
            page={safePage}
            pageSize={pageSize}
            total={orders.length}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPage(1);
              setPageSize(size);
            }}
          />
        </div>
      )}
    </div>
  );
}
