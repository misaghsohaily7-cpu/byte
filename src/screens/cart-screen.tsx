"use client";

/**
 * /cart — guest & signed-in cart lines from `byte-cart-v1`, resolved against
 * live catalog availability and pricing via `/api/shop/cart-status`. Stale or
 * unavailable lines stay visible until removed; price changes require explicit
 * confirmation. Exact BigInt totals via cart-math in Rial, Pishtaz/Tipax
 * shipping quotes, and signed-in checkout via `/api/me/shop-orders/checkout`.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Package, ShoppingBag, Sparkles, Tag, Trash2, Truck } from "lucide-react";
import { localizeDigits } from "@/lib/design/numbers";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { formatIranianRials, formatToman, totalFor } from "@/lib/cart-math";
import { applySafeDiscountsToman } from "@/lib/coupons";
import {
  computeFreeShippingProgress,
  pickCartCrossSellProducts,
} from "@/lib/shop-recommendations";
import {
  SHOP_SHIPPING_METHODS,
  quoteShopShipping,
  shopShippingSchema,
  type ShopShippingMethodCode,
} from "@/lib/shop-shipping";
import { PageHero } from "@/components/layout/page-hero";
import { PageSection } from "@/components/layout/page-section";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { AddToCart } from "@/components/retro/add-to-cart";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Surface } from "@/components/ui/surface";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type CurrentCartVariantStatus = {
  id: string;
  nameFa: string;
  nameEn: string;
  available: boolean;
  priceToman: string | null;
};

type CurrentCartProductStatus = {
  slug: string;
  available: boolean;
  priceToman: string | null;
  variants?: CurrentCartVariantStatus[];
};

async function readCurrentCartProductStatuses(slugs: string[], signal?: AbortSignal): Promise<Record<string, CurrentCartProductStatus>> {
  const response = await fetch("/api/shop/cart-status", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ slugs }),
    signal,
  });
  if (!response.ok) throw new Error(`cart_status_${response.status}`);
  const payload = await response.json() as { items?: unknown };
  if (!Array.isArray(payload.items)) throw new Error("cart_status_invalid_response");
  const result: Record<string, CurrentCartProductStatus> = {};
  for (const value of payload.items) {
    if (typeof value !== "object" || value === null) continue;
    const row = value as Record<string, unknown>;
    if (typeof row.slug !== "string" || typeof row.available !== "boolean") continue;
    const priceToman = typeof row.priceToman === "string" && /^[0-9]{1,15}$/.test(row.priceToman) && BigInt(row.priceToman) > BigInt(0)
      ? row.priceToman
      : null;
    const variants: CurrentCartVariantStatus[] = Array.isArray(row.variants)
      ? row.variants.flatMap((v): CurrentCartVariantStatus[] => {
          if (typeof v !== "object" || v === null) return [];
          const vr = v as Record<string, unknown>;
          if (typeof vr.id !== "string" || typeof vr.available !== "boolean") return [];
          const vPrice =
            typeof vr.priceToman === "string" && /^[0-9]{1,15}$/.test(vr.priceToman) && BigInt(vr.priceToman) > BigInt(0)
              ? vr.priceToman
              : null;
          return [
            {
              id: vr.id,
              nameFa: typeof vr.nameFa === "string" ? vr.nameFa : "",
              nameEn: typeof vr.nameEn === "string" ? vr.nameEn : "",
              available: vr.available,
              priceToman: vPrice,
            },
          ];
        })
      : [];
    result[row.slug] = {
      slug: row.slug,
      available: row.available,
      priceToman,
      ...(variants.length > 0 ? { variants } : {}),
    };
  }
  return result;
}

export function CartScreen() {
  const { getProducts } = useContent();
  const { t, isFa } = useLanguage();
  const { status: authStatus } = useSession();
  const ui = UI.cart as Record<string, string>;
  const shopUi = UI.shop as Record<string, string>;
  const { items, confirmPrice, remove, setQty, clear } = useCart();
  const { toast } = useToast();
  const [confirmingSlug, setConfirmingSlug] = useState<string | null>(null);
  const [statusRefresh, setStatusRefresh] = useState(0);
  const [shippingMethod, setShippingMethod] = useState<ShopShippingMethodCode>("pishtaz");
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [clubState, setClubState] = useState<{
    isMember: boolean;
    shopDiscountPct: number;
    clubFreeShippingToman: number;
  }>({ isMember: false, shopDiscountPct: 0, clubFreeShippingToman: 0 });
  const [couponInput, setCouponInput] = useState("");
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountToman: bigint;
    labelFa: string;
    labelEn: string;
  } | null>(null);
  const [currentStatus, setCurrentStatus] = useState<{
    key: string;
    phase: "loading" | "ready" | "error";
    items: Record<string, CurrentCartProductStatus>;
  }>({ key: "[]", phase: "ready", items: {} });
  const Arrow = isFa ? ArrowLeft : ArrowRight;

  useEffect(() => {
    if (authStatus !== "authenticated") return;
    let alive = true;
    void (async () => {
      try {
        const res = await fetch("/api/me/membership", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          membership?: { status?: string; accessLevel?: string } | null;
          clubPerks?: { shopDiscountPct?: number; clubFreeShippingToman?: number };
        };
        if (!alive) return;
        const activeClub =
          data.membership?.status === "active" &&
          (data.membership.accessLevel === "club" || data.membership.accessLevel === "pro");
        setClubState({
          isMember: activeClub,
          shopDiscountPct: activeClub ? Math.max(0, Math.min(50, Math.floor(data.clubPerks?.shopDiscountPct ?? 0))) : 0,
          clubFreeShippingToman: activeClub ? Math.max(0, Math.floor(data.clubPerks?.clubFreeShippingToman ?? 0)) : 0,
        });
      } catch {
        /* non-critical preview fetch */
      }
    })();
    return () => {
      alive = false;
    };
  }, [authStatus]);

  const cartSlugs = useMemo(() => [...new Set(items.map((item) => item.slug))].sort(), [items]);
  const cartSlugsKey = JSON.stringify(cartSlugs);

  useEffect(() => {
    if (!cartSlugs.length) return;
    let active = true;
    const controller = new AbortController();
    const checkCurrentCatalog = async () => {
      setCurrentStatus((previous) => ({
        key: cartSlugsKey,
        phase: "loading",
        items: previous.key === cartSlugsKey ? previous.items : {},
      }));
      try {
        const statuses = await readCurrentCartProductStatuses(cartSlugs, controller.signal);
        if (active) setCurrentStatus({ key: cartSlugsKey, phase: "ready", items: statuses });
      } catch {
        if (active) setCurrentStatus((previous) => ({
          key: cartSlugsKey,
          phase: "error",
          items: previous.key === cartSlugsKey ? previous.items : {},
        }));
      }
    };

    void checkCurrentCatalog();
    const timer = window.setInterval(checkCurrentCatalog, 60_000);
    window.addEventListener("focus", checkCurrentCatalog);
    window.addEventListener("online", checkCurrentCatalog);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", checkCurrentCatalog);
      window.removeEventListener("online", checkCurrentCatalog);
    };
  }, [cartSlugsKey, statusRefresh]);

  const bySlug = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of getProducts()) map.set(p.slug, p);
    return map;
  }, [getProducts]);

  const lines = items.map((item) => {
    const product = bySlug.get(item.slug) ?? null;
    const hasFreshStatus = currentStatus.key === cartSlugsKey && currentStatus.phase === "ready";
    const live = hasFreshStatus ? currentStatus.items[item.slug] : undefined;
    const liveVariant = item.variantId ? live?.variants?.find((v) => v.id === item.variantId) : undefined;
    const parsedPrice = item.variantId ? (liveVariant?.priceToman ?? null) : (live?.priceToman ?? null);
    const currentPriceToman = parsedPrice && BigInt(parsedPrice) > BigInt(0) ? parsedPrice : null;
    const snapshot = item.variantId ? (item.variantPriceToman ?? item.unitPriceToman ?? null) : (item.unitPriceToman ?? null);
    const available = Boolean(hasFreshStatus && (item.variantId ? liveVariant?.available : live?.available));
    const isChecking = !hasFreshStatus && currentStatus.phase === "loading";
    const statusFailed = currentStatus.key === cartSlugsKey && currentStatus.phase === "error";
    const needsPriceConfirmation = Boolean(available && currentPriceToman && snapshot !== currentPriceToman);
    const unit = hasFreshStatus && available && currentPriceToman && snapshot === currentPriceToman
      ? BigInt(currentPriceToman) * BigInt(10)
      : null;
    const variantLabel = item.variantId
      ? (isFa
          ? (liveVariant?.nameFa || item.variantNameFa || item.variantNameEn || "")
          : (liveVariant?.nameEn || item.variantNameEn || item.variantNameFa || ""))
      : "";
    const priceText = isChecking
      ? (isFa ? "در حال بررسی قیمت و موجودی…" : "Checking current price and stock…")
      : statusFailed
        ? (isFa ? "قیمت فعلی بررسی نشد" : "Current price could not be verified")
        : currentPriceToman
      ? formatToman(BigInt(currentPriceToman), isFa)
      : snapshot
        ? (isFa ? `آخرین قیمت ثبت‌شده: ${formatToman(BigInt(snapshot), true)}` : `Last recorded price: ${formatToman(BigInt(snapshot), false)}`)
        : (isFa ? "محصول در فهرست فعلی نیست" : "Product is no longer listed");
    return { item, product, unit, priceText, currentPriceToman, needsPriceConfirmation, available, hasFreshStatus, isChecking, statusFailed, variantLabel };
  });

  const subtotal = totalFor(lines.map((l) => ({ unitPrice: l.unit, qty: l.item.qty })));
  const hasUnpriced = lines.some((line) => line.unit === null);
  const subtotalToman = subtotal / BigInt(10);
  const defaultFreeOver = SHOP_SHIPPING_METHODS.pishtaz.freeOverToman;
  const effectiveFreeOverToman =
    clubState.isMember &&
    clubState.clubFreeShippingToman > 0 &&
    (defaultFreeOver == null || BigInt(clubState.clubFreeShippingToman) < defaultFreeOver)
      ? BigInt(clubState.clubFreeShippingToman)
      : defaultFreeOver;
  const rawClubDiscountToman =
    clubState.isMember && clubState.shopDiscountPct > 0
      ? (subtotalToman * BigInt(clubState.shopDiscountPct)) / BigInt(100)
      : BigInt(0);
  const discountSummary = applySafeDiscountsToman(
    subtotalToman,
    rawClubDiscountToman,
    appliedCoupon?.discountToman ?? BigInt(0),
  );
  const shippingQuote = quoteShopShipping(shippingMethod, subtotalToman, {
    freeOverToman: effectiveFreeOverToman ?? undefined,
  });
  const payableTotalToman = discountSummary.discountedSubtotalToman + shippingQuote.shippingAmountToman;
  const freeShippingThreshold = effectiveFreeOverToman;
  const freeShippingProgress =
    lines.length > 0 && !hasUnpriced && shippingMethod === "pishtaz" && freeShippingThreshold
      ? computeFreeShippingProgress({ subtotalToman, thresholdToman: freeShippingThreshold })
      : null;
  const crossSellProducts = useMemo(
    () => pickCartCrossSellProducts({ cartSlugs, allProducts: getProducts(), limit: 4 }),
    [cartSlugs, getProducts],
  );

  function mapCheckoutError(code: string, field?: string | null): string {
    if (field === "recipientPhone" || code === "invalid_ir_phone") {
      return isFa ? "شماره موبایل گیرنده باید ۱۱ رقم و با 09 شروع شود." : "Recipient mobile must be an 11-digit 09... number.";
    }
    if (field === "postalCode" || code === "invalid_ir_postal_code") {
      return isFa ? "کد پستی باید ۱۰ رقم باشد." : "Postal code must be 10 digits.";
    }
    if (code === "price_review_required") {
      return isFa ? "قیمت یکی از اقلام تغییر کرده؛ لطفاً قیمت جدید را تأیید کنید." : "One or more item prices changed; please confirm the updated price.";
    }
    if (code === "stock_unavailable" || code === "item_unavailable") {
      return isFa ? "موجودی یا وضعیت فروش یکی از کالاها تغییر کرده است." : "One or more items are unavailable or out of stock.";
    }
    if (code === "payment_unavailable") {
      return isFa ? "درگاه پرداخت در این محیط فعال نیست." : "Payment gateway is currently unavailable.";
    }
    if (code === "invalid_coupon") {
      return isFa ? "کد تخفیف واردشده معتبر نیست یا منقضی شده است." : "The coupon code is invalid or expired.";
    }
    if (code === "rate_limited") {
      return isFa ? "تعداد تلاش‌های ثبت سفارش زیاد بوده؛ کمی بعد دوباره امتحان کنید." : "Too many checkout attempts; please wait and try again.";
    }
    return isFa ? "لطفاً تمام فیلدهای نشانی و مشخصات گیرنده را کامل و صحیح پر کنید." : "Please fill in all recipient and shipping address fields accurately.";
  }

  async function handleCheckout() {
    setCheckoutError("");
    const parsedShipping = shopShippingSchema.safeParse({
      shippingMethod,
      countryCode: "IR",
      recipientName,
      recipientPhone,
      province,
      city,
      postalCode,
      addressLine,
      deliveryNote: deliveryNote.trim() || undefined,
    });
    if (!parsedShipping.success) {
      const issue = parsedShipping.error.issues[0];
      setCheckoutError(mapCheckoutError(issue?.message ?? "invalid_input", issue?.path?.join(".")));
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/me/shop-orders/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map((line) => ({
            productSlug: line.item.slug,
            ...(line.item.variantId ? { variantId: line.item.variantId } : {}),
            quantity: line.item.qty,
          })),
          shipping: parsedShipping.data,
          ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        redirectUrl?: string;
        error?: string;
        field?: string | null;
        code?: string | null;
        orderRef?: string;
      };
      if (payload.error === "payment_status_unknown") {
        setCheckoutError(
          isFa
            ? `پاسخ درگاه نامشخص است؛ لطفاً فعلاً دوباره پرداخت نکنید. شناسه پیگیری: ${payload.orderRef ?? "نامشخص"}`
            : `Gateway status is unknown; please do not retry yet. Reference: ${payload.orderRef ?? "unavailable"}`,
        );
        return;
      }
      if (!response.ok || !payload.redirectUrl) {
        if (payload.error === "price_review_required" || payload.error === "stock_unavailable") {
          setStatusRefresh((value) => value + 1);
        }
        setCheckoutError(mapCheckoutError(payload.code || payload.error || "invalid_input", payload.field));
        return;
      }
      window.location.assign(payload.redirectUrl);
    } catch {
      setCheckoutError(isFa ? "خطا در برقراری ارتباط با سرور." : "Network error while starting checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageHero
        breadcrumbs={[{ label: t(ui, "title") }]}
        kicker={ui.kicker}
        title={t(ui, "title")}
        description={t(ui, "sub")}
        aside={
          <Card className="items-center justify-center p-5">
            <PixelCrumb size={104} />
          </Card>
        }
      >
        {lines.length > 0 && (
          <Badge dir={isFa ? "rtl" : "ltr"} variant="outline" className="mt-4 shadow-hard-sm">
            {lines.reduce((s, l) => s + l.item.qty, 0)} {isFa ? ui.items_count_fa : ui.items_count_en}
          </Badge>
        )}
      </PageHero>

      {/* ---------------- body ---------------- */}
      <PageSection tone="dim" border="none" className="flex-1" containerClassName="grid gap-6 md:grid-cols-[1fr_320px]">
          {/* lines */}
          <div className="min-w-0 space-y-3">
            {lines.length > 0 && (
              <div className="space-y-3">
                {/* 3-step checkout progress strip */}
                <ol
                  aria-label={t(ui, "title")}
                  className="grid grid-cols-3 gap-2"
                >
                  {[
                    { label: t(ui, "step_bag"), state: !hasUnpriced ? "done" : "active" },
                    { label: t(ui, "step_shipping"), state: !hasUnpriced ? "active" : "todo" },
                    { label: t(ui, "step_payment"), state: "todo" },
                  ].map((step) => (
                    <li
                      key={step.label}
                      className={cn(
                        "flex items-center justify-center gap-1.5 rounded-base border-2 border-border px-2 py-2 text-center font-mono text-[10px] font-bold uppercase tracking-wider",
                        step.state === "done"
                          ? "bg-leaf-deep text-cream shadow-hard-xs"
                          : step.state === "active"
                            ? "bg-mustard text-ink-on-accent shadow-hard-sm"
                            : "bg-surface text-ink-soft",
                      )}
                    >
                      {step.state === "done" && <Check className="h-3 w-3 shrink-0" aria-hidden />}
                      <span className="truncate">{step.label}</span>
                    </li>
                  ))}
                </ol>

                {/* Free Pishtaz shipping threshold banner */}
                {freeShippingProgress && (
                  <div className="surface-raised-sm bg-surface px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
                      <span className="flex items-center gap-1.5">
                        <Truck className={cn("h-4 w-4 shrink-0", freeShippingProgress.unlocked ? "text-leaf-deep" : "text-brand-deep")} aria-hidden />
                        {freeShippingProgress.unlocked
                          ? t(ui, "free_shipping_unlocked")
                          : (
                            <span>
                              <bdi dir="ltr" className="font-mono font-bold text-brand-deep">
                                {formatToman(freeShippingProgress.remainingToman, isFa)}
                              </bdi>{" "}
                              {t(ui, "free_shipping_remaining")}
                            </span>
                          )}
                      </span>
                      <span dir="ltr" className="font-mono text-[10px] font-bold text-ink-soft">
                        {localizeDigits(String(freeShippingProgress.percent), isFa ? "fa" : "en")}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={freeShippingProgress.percent}
                      aria-label={t(ui, "shipping")}
                      className="mt-2 h-2.5 w-full overflow-hidden rounded-base border-2 border-border bg-cream"
                    >
                      <div
                        className={cn("h-full transition-all duration-300", freeShippingProgress.unlocked ? "bg-leaf-deep" : "bg-mustard")}
                        style={{ width: `${freeShippingProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            {lines.length === 0 ? (
              <Surface variant="dashed" className="flex min-h-[280px] flex-col items-center justify-center p-8 text-center">
                <ShoppingBag className="h-8 w-8 text-ink-soft" aria-hidden />

                <p className="mt-3 max-w-[42ch] text-sm leading-6 text-ink-soft">
                  {isFa ? ui.empty_fa : ui.empty_en}
                </p>
                <Button asChild variant="mustard" className="mt-5 text-xs">
                  <Link href="/shop">
                    {isFa ? ui.browse_fa : ui.browse_en}
                    <Arrow className="h-4 w-4" aria-hidden />
                  </Link>
                </Button>
              </Surface>
            ) : (
              lines.map(({ item, product, unit, priceText, currentPriceToman, needsPriceConfirmation, available, hasFreshStatus, isChecking, statusFailed, variantLabel }) => {
                const nameFa = product?.name_fa ?? item.slug;
                const nameEn = product?.name_en ?? item.slug;
                const name = isFa ? nameFa : nameEn;
                const thumb = product?.image || product?.images?.[0] || "";
                const selectedProductVariant =
                  item.variantId && product?.variants
                    ? (product.variants.find((v) => v.id === item.variantId) ?? null)
                    : null;
                return (
                  <article
                    key={item.slug}
                    dir="auto"
                    className="flex flex-wrap items-center gap-3 surface-raised-sm p-3 sm:gap-4 sm:p-4"
                  >
                    {/* thumb — image or mono SKU block */}
                    {product ? (
                      <Link
                        href={`/shop/${product.slug}`}
                        aria-label={name}
                        className="h-16 w-16 shrink-0 overflow-hidden rounded-base border-2 border-border bg-cream"
                      >
                        {thumb ? (
                          <img src={thumb} alt="" width={64} height={64} loading="lazy" decoding="async" className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center">
                            <Package className="h-6 w-6 text-ink-soft" aria-hidden />
                          </span>
                        )}
                        <span className="sr-only">{name}</span>
                      </Link>
                    ) : (
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-base border-2 border-border bg-cream">
                        <Package className="h-6 w-6 text-ink-soft" aria-hidden />
                      </span>
                    )}

                    <div className="min-w-0 flex-1">
                      {product ? (
                        <Link href={`/shop/${product.slug}`} className="block truncate font-display text-base font-bold hover:underline">
                          {name}
                        </Link>
                      ) : (
                        <p className="truncate font-display text-base font-bold">{name}</p>
                      )}
                      {product && (isFa ? product.name_en : product.name_fa) && (
                        <p className="truncate font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                          {isFa ? product.name_en : product.name_fa}
                        </p>
                      )}
                      {variantLabel && (
                        <Badge variant="outline" size="xs" className="mt-1 bg-cream font-body font-bold text-ink">
                          {isFa ? `مدل: ${variantLabel}` : `Variant: ${variantLabel}`}
                        </Badge>
                      )}
                      <p dir="ltr" className="mt-1 font-mono text-[11px] tracking-wider text-ink-soft">
                        {isFa ? ui.unit_fa : ui.unit_en}: {priceText}
                        {unit === null && (
                          <span className="ms-2 text-brand-deep">·</span>
                        )}
                      </p>
                      {isChecking && (
                        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-ink-soft">
                          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                          {isFa ? "قیمت و موجودی در حال بررسی است؛ جمع سبد تا آن زمان نمایش داده نمی‌شود." : "Checking the current price and stock. The total stays hidden until verification."}
                        </p>
                      )}
                      {hasFreshStatus && !available && (
                        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-brand-deep">
                          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                          {isFa ? "این محصول فعلاً قابل خرید نیست؛ می‌توانید تعداد را کم یا آن را حذف کنید." : "This item is currently unavailable. You can reduce its quantity or remove it."}
                        </p>
                      )}
                      {statusFailed && (
                        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs leading-5 text-brand-deep">
                          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                          {isFa ? "قیمت و موجودی فعلی تأیید نشد؛ برای جلوگیری از مبلغ نادرست، جمع محاسبه نمی‌شود." : "Current price and stock could not be verified, so the total is hidden."}
                        </p>
                      )}
                      {hasFreshStatus && available && !currentPriceToman && (
                        <p role="status" className="mt-2 flex items-center gap-1.5 text-xs leading-5 text-brand-deep">
                          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
                          {isFa
                            ? "قیمت عددی و قابل تأیید برای این محصول ثبت نشده؛ جمع سبد محاسبه نمی‌شود."
                            : "This product has no verifiable numeric price; the cart total is not calculated."}
                        </p>
                      )}
                      {needsPriceConfirmation && currentPriceToman && (
                        <div role="status" className="mt-2 border-s-2 border-mustard ps-3 text-xs leading-5">
                          <p className="font-semibold">
                            {isFa
                              ? item.unitPriceToman
                                ? `قیمت از ${formatToman(BigInt(item.unitPriceToman), true)} به ${formatToman(BigInt(currentPriceToman), true)} تغییر کرده است.`
                                : `قیمت هنگام افزودن ثبت نشده؛ قیمت فعلی ${formatToman(BigInt(currentPriceToman), true)} است.`
                              : item.unitPriceToman
                                ? `Price changed from ${formatToman(BigInt(item.unitPriceToman), false)} to ${formatToman(BigInt(currentPriceToman), false)}.`
                                : `The added price was not recorded. Current price: ${formatToman(BigInt(currentPriceToman), false)}.`}
                          </p>
                          <Button
                            type="button"
                            disabled={confirmingSlug === item.slug}
                            onClick={async () => {
                              setConfirmingSlug(item.slug);
                              const result = await confirmPrice(item.slug, currentPriceToman, item.variantId);
                              setConfirmingSlug(null);
                              if (result.currentPriceToman) setStatusRefresh((value) => value + 1);
                              toast({ description: result.accepted
                                ? (isFa ? "قیمت فعلی تأیید شد." : "Current price confirmed.")
                                : result.currentPriceToman
                                  ? (isFa ? "قیمت دوباره تغییر کرده؛ مبلغ تازه را بررسی و تأیید کنید." : "The price changed again. Review and confirm the new amount.")
                                  : (isFa ? "قیمت تأیید نشد؛ موجودی یا وضعیت محصول تغییر کرده است." : "Price was not confirmed; availability may have changed.") });
                            }}
                            variant="mustard"
                            size="sm"
                            className="mt-2 min-h-9 h-9 text-[10px] disabled:cursor-wait disabled:opacity-60"
                          >
                            {confirmingSlug === item.slug
                              ? (isFa ? "در حال بررسی…" : "CHECKING…")
                              : (isFa ? "قیمت جدید را می‌پذیرم" : "ACCEPT NEW PRICE")}
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* stepper (shared control) */}
                    {product ? (
                      <AddToCart
                        product={product}
                        variant={selectedProductVariant}
                        showCartLink={false}
                        disableIncrement={!hasFreshStatus || !available || needsPriceConfirmation || currentPriceToman === null}
                      />
                    ) : (
                      <div className="flex min-h-[var(--sp-10)] items-stretch overflow-hidden rounded-base border-2 border-border bg-cream shadow-hard-sm">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={isFa ? ui.dec_aria_fa : ui.dec_aria_en}
                          onClick={() => item.qty <= 1 ? remove(item.slug) : setQty(item.slug, item.qty - 1)}
                          className="h-auto min-h-[var(--sp-10)] w-[var(--sp-10)] rounded-none border-0 bg-surface shadow-none hover:bg-surface-dim"
                        >−</Button>
                        <span dir="ltr" className="flex min-w-9 items-center justify-center border-x-2 border-border bg-mustard px-1 font-mono text-xs font-bold text-ink-on-accent">{item.qty}</span>
                        <Button type="button" variant="ghost" size="icon" disabled aria-label={isFa ? ui.inc_aria_fa : ui.inc_aria_en} className="h-auto min-h-[var(--sp-10)] w-[var(--sp-10)] rounded-none border-0 shadow-none">＋</Button>
                      </div>
                    )}

                    <div className="text-end">
                      <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                        {t(ui, "line_total")}
                      </p>
                      <p dir="ltr" className={cn("font-mono text-sm font-bold", !unit && "text-ink-soft")}>
                        {unit === null ? "—" : formatIranianRials(unit * BigInt(item.qty), isFa)}
                      </p>
                    </div>

                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={() => {
                        remove(item.slug);
                        toast({ description: isFa ? ui.removed_fa : ui.removed_en });
                      }}
                      aria-label={`${isFa ? ui.remove_aria_fa : ui.remove_aria_en}: ${name}`}
                      className="h-9 w-9 min-h-9 shrink-0 bg-cream text-brand-deep hover:bg-brand-deep hover:text-cream"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </Button>
                  </article>
                );
              })
            )}

            {lines.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  clear();
                  toast({ description: isFa ? ui.cleared_fa : ui.cleared_en });
                }}
                className="text-[10px]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                {isFa ? ui.clear_fa : ui.clear_en}
              </Button>
            )}

            {lines.length > 0 && (
              <section aria-label={t(ui, "shipping_title")} className="surface-raised-sm mt-4 p-4 sm:p-5">
                <div className="flex items-center gap-2 border-b-2 border-line pb-3">
                  <Truck className="h-4 w-4 text-brand-deep" aria-hidden />
                  <h2 className="font-display text-base font-bold">{t(ui, "shipping_title")}</h2>
                </div>

                <div className="mt-4">
                  <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-ink-soft">
                    {t(ui, "shipping_method")}
                  </p>
                  <div className="mt-2 grid gap-3 sm:grid-cols-2">
                    {(["pishtaz", "tipax"] as const).map((code) => {
                      const def = SHOP_SHIPPING_METHODS[code];
                      const active = shippingMethod === code;
                      const quote = quoteShopShipping(code, subtotalToman, {
                        freeOverToman: effectiveFreeOverToman ?? undefined,
                      });
                      const priceLabel = quote.paymentMode === "cod"
                        ? t(ui, "shipping_cod")
                        : quote.freeShippingApplied
                          ? t(ui, "shipping_free")
                          : formatToman(quote.shippingAmountToman, isFa);
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setShippingMethod(code)}
                          aria-pressed={active}
                          className={cn(
                            "pressable-sm flex flex-col items-start rounded-base border-2 p-3 text-start transition-colors",
                            active
                              ? "border-border bg-mustard/25 shadow-hard-sm"
                              : "border-border bg-cream hover:bg-surface-dim",
                          )}
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold">
                              {active && <Check className="h-3.5 w-3.5 shrink-0 text-leaf-deep" aria-hidden />}
                              {isFa ? def.nameFa : def.nameEn}
                            </span>
                            <Badge variant={active ? "mustard" : "outline"} size="xs">
                              {priceLabel}
                            </Badge>
                          </div>
                          <span className="mt-1 text-xs text-ink-soft">
                            {isFa ? def.etaFa : def.etaEn}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="cart-recipient-name" className="text-xs font-semibold">
                      {t(ui, "recipient_name")}
                    </Label>
                    <Input
                      id="cart-recipient-name"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      autoComplete="name"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="cart-recipient-phone" className="text-xs font-semibold">
                      {t(ui, "recipient_phone")}
                    </Label>
                    <Input
                      id="cart-recipient-phone"
                      dir="ltr"
                      type="tel"
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="09123456789"
                      autoComplete="tel"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="cart-province" className="text-xs font-semibold">
                      {t(ui, "province")}
                    </Label>
                    <Input
                      id="cart-province"
                      value={province}
                      onChange={(e) => setProvince(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="cart-city" className="text-xs font-semibold">
                      {t(ui, "city")}
                    </Label>
                    <Input
                      id="cart-city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="cart-postal-code" className="text-xs font-semibold">
                      {t(ui, "postal_code")}
                    </Label>
                    <Input
                      id="cart-postal-code"
                      dir="ltr"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="1234567890"
                      autoComplete="postal-code"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label htmlFor="cart-delivery-note" className="text-xs font-semibold">
                      {t(ui, "delivery_note")}
                    </Label>
                    <Input
                      id="cart-delivery-note"
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="cart-address-line" className="text-xs font-semibold">
                      {t(ui, "address_line")}
                    </Label>
                    <Input
                      id="cart-address-line"
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                      autoComplete="street-address"
                      className="mt-1"
                    />
                  </div>
                </div>
              </section>
            )}

            {lines.length > 0 && currentStatus.key === cartSlugsKey && currentStatus.phase === "error" && (
              <Button
                type="button"
                variant="mustard"
                size="sm"
                onClick={() => setStatusRefresh((value) => value + 1)}
                className="text-xs"
              >
                {isFa ? "بررسی دوبارهٔ قیمت و موجودی" : "RECHECK PRICE AND STOCK"}
              </Button>
            )}
          </div>

          {/* summary rail */}
          <aside className="h-fit md:sticky md:top-[calc(var(--site-header-h)+1rem)]">
            <Card className="gap-0 border-s-4 border-s-mustard bg-surface p-5 text-ink shadow-hard-lg">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-brand-deep">
                {isFa ? ui.summary_title_fa : ui.summary_title_en}
              </p>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {t(ui, "subtotal")}
              </p>
              <p dir="ltr" className="mt-1 font-mono text-lg font-bold text-ink">
                {lines.length === 0 || hasUnpriced ? "—" : formatIranianRials(subtotal, isFa)}
              </p>

              <p className="mt-3 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {t(ui, "shipping")}
              </p>
              <p dir={shippingQuote.paymentMode === "cod" || shippingQuote.freeShippingApplied ? undefined : "ltr"} className="mt-1 font-mono text-sm font-bold text-ink">
                {lines.length === 0 || hasUnpriced
                  ? "—"
                  : shippingQuote.paymentMode === "cod"
                    ? t(ui, "shipping_cod")
                    : shippingQuote.freeShippingApplied
                      ? t(ui, "shipping_free")
                      : formatIranianRials(shippingQuote.shippingAmountToman * BigInt(10), isFa)}
              </p>

              {lines.length > 0 && !hasUnpriced && discountSummary.appliedClubDiscountToman > BigInt(0) && (
                <div className="mt-3 rounded-base border border-leaf-deep/35 bg-leaf/10 px-3 py-2 text-xs text-ink">
                  <p className="font-body font-bold text-leaf-deep">
                    {isFa
                      ? `تخفیف عضویت بایت کلاب (${localizeDigits(String(clubState.shopDiscountPct), "fa")}٪)`
                      : `BYTE Club Member Discount (${clubState.shopDiscountPct}%)`}
                  </p>
                  <p dir="ltr" className="mt-0.5 font-mono font-bold text-ink">
                    −{formatToman(discountSummary.appliedClubDiscountToman, isFa)}
                  </p>
                </div>
              )}

              {lines.length > 0 && !hasUnpriced && (
                <div className="mt-3 space-y-1.5 border-t border-line pt-3">
                  <p className="font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                    {isFa ? "کد تخفیف" : "COUPON CODE"}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Input
                      dir="ltr"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase());
                        setCouponError("");
                      }}
                      placeholder="BYTE20"
                      className="h-9 border-border bg-surface-dim font-mono text-xs text-ink placeholder:text-ink-soft/70"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="mustard"
                      disabled={couponChecking || !couponInput.trim()}
                      onClick={async () => {
                        const code = couponInput.trim();
                        if (!code) return;
                        setCouponChecking(true);
                        setCouponError("");
                        try {
                          const res = await fetch("/api/coupons/validate", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              code,
                              scope: "shop",
                              subtotalToman: subtotalToman.toString(),
                            }),
                          });
                          const payload = (await res.json().catch(() => ({}))) as {
                            valid?: boolean;
                            code?: string;
                            discountToman?: string;
                            labelFa?: string;
                            labelEn?: string;
                            reason?: string;
                          };
                          if (!res.ok || !payload.valid || !payload.discountToman) {
                            setAppliedCoupon(null);
                            setCouponError(
                              payload.reason === "min_subtotal_not_met"
                                ? (isFa ? "مبلغ سبد به حداقل لازم این کد نرسیده است." : "Cart subtotal is below this coupon's minimum.")
                                : (isFa ? "کد تخفیف معتبر نیست یا منقضی شده است." : "Coupon is invalid or expired."),
                            );
                            return;
                          }
                          setAppliedCoupon({
                            code: payload.code || code.toUpperCase(),
                            discountToman: BigInt(payload.discountToman),
                            labelFa: payload.labelFa || "",
                            labelEn: payload.labelEn || "",
                          });
                        } catch {
                          setCouponError(isFa ? "بررسی کد تخفیف ناموفق بود." : "Could not validate coupon.");
                        } finally {
                          setCouponChecking(false);
                        }
                      }}
                      className="h-9 shrink-0 gap-1 text-[10px]"
                    >
                      <Tag className="size-3.5" aria-hidden />
                      {couponChecking ? "…" : (isFa ? "اعمال" : "Apply")}
                    </Button>
                  </div>
                  {appliedCoupon && (
                    <div className="flex items-center justify-between gap-2 rounded-base border border-border bg-surface-dim px-2.5 py-1.5 text-xs text-ink">
                      <span>
                        <strong dir="ltr" className="font-mono text-brand-deep">{appliedCoupon.code}</strong>
                        {" · "}−{formatToman(discountSummary.appliedCouponDiscountToman, isFa)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          setCouponInput("");
                        }}
                        className="text-[11px] font-bold text-brand-deep underline hover:text-ink"
                      >
                        {isFa ? "حذف" : "Remove"}
                      </button>
                    </div>
                  )}
                  {couponError && <p className="text-[11px] font-semibold text-brand-deep">{couponError}</p>}
                </div>
              )}

              <p className="mt-3 border-t border-line pt-3 font-mono text-[10px] uppercase tracking-widest text-ink-soft">
                {t(ui, "payable_total")}
              </p>
              <p dir="ltr" className="mt-1 font-mono text-2xl font-bold text-brand-deep">
                {lines.length === 0 || hasUnpriced ? "—" : formatIranianRials(payableTotalToman * BigInt(10), isFa)}
              </p>

              {hasUnpriced && (
                <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-ink-soft">
                  {isFa
                    ? "جمع تا زمان تأیید قیمت‌های تغییرکرده یا بررسی اقلام ناموجود محاسبه نمی‌شود."
                    : "TOTAL IS HELD UNTIL CHANGED PRICES ARE CONFIRMED AND UNAVAILABLE LINES ARE REVIEWED."}
                </p>
              )}

              {checkoutError && (
                <p role="alert" className="mt-3 rounded-base border border-brand-deep/40 bg-brand/10 px-3 py-2 text-xs font-semibold leading-5 text-brand-deep">
                  {checkoutError}
                </p>
              )}

              {authStatus !== "authenticated" ? (
                <Button asChild variant="mustard" className="mt-5 min-h-12 w-full text-xs">
                  <Link href="/login?next=/cart">
                    <ShoppingBag className="h-4 w-4" aria-hidden />
                    {isFa ? ui.checkout_login_fa : ui.checkout_login_en}
                  </Link>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="mustard"
                  disabled={lines.length === 0 || hasUnpriced || submitting}
                  onClick={() => void handleCheckout()}
                  className="mt-5 min-h-12 w-full text-xs"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden />
                  {submitting
                    ? (isFa ? ui.checkout_submitting_fa : ui.checkout_submitting_en)
                    : (isFa ? ui.checkout_fa : ui.checkout_en)}
                </Button>
              )}
              <p className="mt-2 text-center font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                {isFa ? ui.checkout_note_fa : ui.checkout_note_en}
              </p>

              <div className="mt-4 rounded-base border border-line bg-surface-dim p-3 text-xs text-ink">
                <p className="flex items-center gap-1.5 font-display text-xs font-bold text-brand-deep">
                  <Sparkles className="size-3.5 shrink-0" aria-hidden />
                  {isFa ? "مزایای اعضای بایت کلاب (LAB)" : "BYTE LAB Member Perks"}
                </p>
                <p className="mt-1 leading-5 text-ink-soft">
                  {isFa
                    ? "اعضای فعال کلاب از تخفیف ویژهٔ اعضا و سقف پایین‌تر ارسال رایگان روی خریدهای فروشگاه بهره‌مند می‌شوند."
                    : "Active Club members unlock member shop perks and priority shipping thresholds."}
                </p>
                <Link
                  href="/club?from=cart"
                  className="mt-1.5 inline-block font-body text-[11px] font-bold text-brand-deep underline underline-offset-4 hover:text-ink"
                >
                  {isFa ? "مشاهده مزایا و عضویت ←" : "See Club perks →"}
                </Link>
              </div>

              <Button
                asChild
                variant="outline"
                className="mt-5 w-full text-[10px]"
              >
                <Link href="/shop">
                  <Arrow className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
                  {isFa ? ui.back_shop_fa : ui.back_shop_en}
                </Link>
              </Button>
            </Card>
            <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-ink-soft">
              {t(shopUi, "kicker")} · {isFa ? "حداکثر ۹۹ از هر قلم" : "MAX 99 PER ITEM"}
            </p>
          </aside>
      </PageSection>

      {lines.length > 0 && crossSellProducts.length > 0 && (
        <PageSection
          tone="cream"
          border="top"
          ariaLabel={isFa ? "پیشنهاد مکمل برای سبد شما" : "Pairs well with your cart"}
        >
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-brand-deep" aria-hidden />
              <h2 className="font-display text-xl font-bold sm:text-2xl">
                {isFa ? "پیشنهاد مکمل برای سبد شما" : "Pairs well with your cart"}
              </h2>
            </div>
            <Link
              href="/shop"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-brand-deep hover:underline"
            >
              {isFa ? "مشاهده فروشگاه" : "Browse shop"}
              <Arrow className="size-4" aria-hidden />
            </Link>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {crossSellProducts.map((product) => (
              <li key={product.slug}>
                <Surface variant="raised-sm" className="flex h-full flex-col justify-between bg-surface p-3.5">
                  <div>
                    <Link href={`/shop/${product.slug}`} className="group block">
                      <div className="aspect-[4/3] overflow-hidden rounded-base border border-border bg-cream">
                        {product.image ? (
                          <img
                            src={product.image}
                            alt={isFa ? product.name_fa : product.name_en}
                            width={400}
                            height={300}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Package className="size-8 text-ink-soft" aria-hidden />
                          </div>
                        )}
                      </div>
                      <h3 className="mt-3 line-clamp-2 font-display text-sm font-bold leading-snug text-ink group-hover:text-brand-deep">
                        {isFa ? product.name_fa : product.name_en}
                      </h3>
                    </Link>
                    {product.price_toman && (
                      <p dir="ltr" className="mt-1.5 font-mono text-xs font-bold text-ink-soft">
                        {formatToman(BigInt(product.price_toman), isFa)}
                      </p>
                    )}
                  </div>
                  <AddToCart product={product} showCartLink={false} className="mt-3 w-full" />
                </Surface>
              </li>
            ))}
          </ul>
        </PageSection>
      )}
    </div>
  );
}
