"use client";

/**
 * P1 — /cart. Guest cart lines from `byte-cart-v1`, resolved against the
 * live catalog. Stale or unavailable lines stay visible until the user
 * removes them. Price changes require an explicit confirmation. Line = thumb
 * + bilingual name + verified unit price + stepper +
 * remove + exact BigInt line total. Subtotal via cart-math in Rial. CHECKOUT is deliberately DISABLED — ordering is
 * Phase 3B, the card says so honestly. Empty → the shelf doorway.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Package, ShoppingBag, Trash2 } from "lucide-react";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import { UI, type Product, useContent } from "@/data/client";
import { formatIranianRials, formatToman, totalFor } from "@/lib/cart-math";
import { PixelCrumb } from "@/components/pixel/pixel-crumb";
import { AddToCart } from "@/components/retro/add-to-cart";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type CurrentCartProductStatus = { slug: string; available: boolean; priceToman: string | null };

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
    result[row.slug] = { slug: row.slug, available: row.available, priceToman };
  }
  return result;
}

export function CartScreen() {
  const { getProducts } = useContent();
  const { t, isFa } = useLanguage();
  const ui = UI.cart as Record<string, string>;
  const shopUi = UI.shop as Record<string, string>;
  const { items, confirmPrice, remove, setQty, clear } = useCart();
  const { toast } = useToast();
  const [confirmingSlug, setConfirmingSlug] = useState<string | null>(null);
  const [statusRefresh, setStatusRefresh] = useState(0);
  const [currentStatus, setCurrentStatus] = useState<{
    key: string;
    phase: "loading" | "ready" | "error";
    items: Record<string, CurrentCartProductStatus>;
  }>({ key: "[]", phase: "ready", items: {} });
  const Arrow = isFa ? ArrowLeft : ArrowRight;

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
    const parsedPrice = live?.priceToman ?? null;
    const currentPriceToman = parsedPrice && BigInt(parsedPrice) > BigInt(0) ? parsedPrice : null;
    const snapshot = item.unitPriceToman ?? null;
    const available = Boolean(hasFreshStatus && live?.available);
    const isChecking = !hasFreshStatus && currentStatus.phase === "loading";
    const statusFailed = currentStatus.key === cartSlugsKey && currentStatus.phase === "error";
    const needsPriceConfirmation = Boolean(available && currentPriceToman && snapshot !== currentPriceToman);
    const unit = hasFreshStatus && available && currentPriceToman && snapshot === currentPriceToman
      ? BigInt(currentPriceToman) * BigInt(10)
      : null;
    const priceText = isChecking
      ? (isFa ? "در حال بررسی قیمت و موجودی…" : "Checking current price and stock…")
      : statusFailed
        ? (isFa ? "قیمت فعلی بررسی نشد" : "Current price could not be verified")
        : currentPriceToman
      ? formatToman(BigInt(currentPriceToman), isFa)
      : item.unitPriceToman
        ? (isFa ? `آخرین قیمت ثبت‌شده: ${formatToman(BigInt(item.unitPriceToman), true)}` : `Last recorded price: ${formatToman(BigInt(item.unitPriceToman), false)}`)
        : (isFa ? "محصول در فهرست فعلی نیست" : "Product is no longer listed");
    return { item, product, unit, priceText, currentPriceToman, needsPriceConfirmation, available, hasFreshStatus, isChecking, statusFailed };
  });

  const subtotal = totalFor(lines.map((l) => ({ unitPrice: l.unit, qty: l.item.qty })));
  const hasUnpriced = lines.some((line) => line.unit === null);

  return (
    <div className="flex flex-1 flex-col">
      {/* ---------------- header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-14">
          <PixelCrumb />
          <p className="mt-4 font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {ui.kicker}
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold sm:text-4xl">
            {t(ui, "title_fa")}
          </h1>
          <p className="mt-3 max-w-[60ch] leading-7 text-ink-soft">{t(ui, "sub_fa")}</p>
          {lines.length > 0 && (
            <p dir="ltr" className="mt-3 inline-block surface-raised-sm px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-widest">
              {lines.reduce((s, l) => s + l.item.qty, 0)} {isFa ? ui.items_count_fa : ui.items_count_en}
            </p>
          )}
        </div>
      </section>

      {/* ---------------- body ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-[1fr_320px] md:py-14">
          {/* lines */}
          <div className="min-w-0 space-y-3">
            {lines.length === 0 ? (
              <div className="flex min-h-[280px] flex-col items-center justify-center border-2 border-dashed border-line bg-cream p-8 text-center">
                <ShoppingBag className="h-8 w-8 text-ink-soft" aria-hidden />
                <p className="mt-3 font-pixel text-[10px] leading-relaxed text-ink-soft">{ui.err_code}</p>
                <p className="mt-3 max-w-[42ch] text-sm leading-6 text-ink-soft">
                  {isFa ? ui.empty_fa : ui.empty_en}
                </p>
                <Link
                  href="/shop"
                  className="mt-5 inline-flex min-h-12 items-center gap-2 border-2 border-ink bg-mustard px-4 py-2 font-mono text-xs font-bold uppercase tracking-widest text-ink-on-accent pressable-sm hover:bg-mustard/90"
                >
                  {isFa ? ui.browse_fa : ui.browse_en}
                  <Arrow className="h-4 w-4" aria-hidden />
                </Link>
              </div>
            ) : (
              lines.map(({ item, product, unit, priceText, currentPriceToman, needsPriceConfirmation, available, hasFreshStatus, isChecking, statusFailed }) => {
                const nameFa = product?.name_fa ?? item.slug;
                const nameEn = product?.name_en ?? item.slug;
                const name = isFa ? nameFa : nameEn;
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
                        className="h-16 w-16 shrink-0 overflow-hidden border-2 border-ink bg-cream"
                      >
                        {product.image ? (
                          <img src={product.image} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center">
                            <Package className="h-6 w-6 text-ink-soft" aria-hidden />
                          </span>
                        )}
                      </Link>
                    ) : (
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-ink bg-cream">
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
                          <button
                            type="button"
                            disabled={confirmingSlug === item.slug}
                            onClick={async () => {
                              setConfirmingSlug(item.slug);
                              const result = await confirmPrice(item.slug, currentPriceToman);
                              setConfirmingSlug(null);
                              if (result.currentPriceToman) setStatusRefresh((value) => value + 1);
                              toast({ description: result.accepted
                                ? (isFa ? "قیمت فعلی تأیید شد." : "Current price confirmed.")
                                : result.currentPriceToman
                                  ? (isFa ? "قیمت دوباره تغییر کرده؛ مبلغ تازه را بررسی و تأیید کن." : "The price changed again. Review and confirm the new amount.")
                                  : (isFa ? "قیمت تأیید نشد؛ موجودی یا وضعیت محصول تغییر کرده است." : "Price was not confirmed; availability may have changed.") });
                            }}
                            className="mt-2 min-h-9 border-2 border-ink bg-mustard px-3 font-mono text-[10px] font-bold text-ink-on-accent pressable-sm disabled:cursor-wait disabled:opacity-60"
                          >
                            {confirmingSlug === item.slug
                              ? (isFa ? "در حال بررسی…" : "CHECKING…")
                              : (isFa ? "قیمت جدید را می‌پذیرم" : "ACCEPT NEW PRICE")}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* stepper (shared control) */}
                    {product ? (
                      <AddToCart
                        product={product}
                        showCartLink={false}
                        disableIncrement={!hasFreshStatus || !available || needsPriceConfirmation || currentPriceToman === null}
                      />
                    ) : (
                      <div className="flex min-h-[var(--sp-10)] items-stretch border-2 border-ink bg-cream shadow-hard-sm">
                        <button
                          type="button"
                          aria-label={isFa ? ui.dec_aria_fa : ui.dec_aria_en}
                          onClick={() => item.qty <= 1 ? remove(item.slug) : setQty(item.slug, item.qty - 1)}
                          className="flex w-[var(--sp-10)] items-center justify-center bg-surface hover:bg-surface-dim"
                        >−</button>
                        <span dir="ltr" className="flex min-w-9 items-center justify-center border-x-2 border-ink bg-mustard px-1 font-mono text-xs font-bold text-ink-on-accent">{item.qty}</span>
                        <button type="button" disabled aria-label={isFa ? ui.inc_aria_fa : ui.inc_aria_en} className="flex w-[var(--sp-10)] cursor-not-allowed items-center justify-center opacity-40">+</button>
                      </div>
                    )}

                    <div className="text-end">
                      <p className="font-mono text-[9px] uppercase tracking-widest text-ink-soft">
                        {t(ui, "line_total_fa")}
                      </p>
                      <p dir="ltr" className={cn("font-mono text-sm font-bold", !unit && "text-ink-soft")}>
                        {unit === null ? "—" : formatIranianRials(unit * BigInt(item.qty), isFa)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        remove(item.slug);
                        toast({ description: isFa ? ui.removed_fa : ui.removed_en });
                      }}
                      aria-label={`${isFa ? ui.remove_aria_fa : ui.remove_aria_en}: ${name}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-ink bg-cream text-brand-deep pressable-sm hover:bg-brand-deep hover:text-cream"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </article>
                );
              })
            )}

            {lines.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  clear();
                  toast({ description: isFa ? ui.cleared_fa : ui.cleared_en });
                }}
                className="inline-flex min-h-10 items-center gap-1.5 surface-raised-sm px-3 font-mono text-[10px] font-bold uppercase tracking-widest hover:bg-surface-dim"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden />
                {isFa ? ui.clear_fa : ui.clear_en}
              </button>
            )}

            {lines.length > 0 && currentStatus.key === cartSlugsKey && currentStatus.phase === "error" && (
              <button
                type="button"
                onClick={() => setStatusRefresh((value) => value + 1)}
                className="min-h-10 border-2 border-ink bg-mustard px-3 text-xs font-bold pressable-sm"
              >
                {isFa ? "بررسی دوبارهٔ قیمت و موجودی" : "RECHECK PRICE AND STOCK"}
              </button>
            )}
          </div>

          {/* summary rail */}
          <aside className="h-fit md:sticky md:top-24">
            <div className="border-2 border-ink bg-ink p-5 text-cream shadow-hard-lg">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-mustard">
                TOTAL.SYS
              </p>
              <p className="mt-4 font-mono text-[10px] uppercase tracking-widest text-cream/60">
                {t(ui, "subtotal_fa")}
              </p>
              <p dir="ltr" className="mt-1 font-mono text-2xl font-bold text-mustard">
                {lines.length === 0 || hasUnpriced ? "—" : formatIranianRials(subtotal, isFa)}
              </p>
              {hasUnpriced && (
                <p className="mt-2 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-cream/70">
                  {isFa
                    ? "جمع تا زمان تأیید قیمت‌های تغییرکرده یا بررسی اقلام ناموجود محاسبه نمی‌شود."
                    : "TOTAL IS HELD UNTIL CHANGED PRICES ARE CONFIRMED AND UNAVAILABLE LINES ARE REVIEWED."}
                </p>
              )}

              {/* 3B gate — honest, disabled, no fake flow */}
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="mt-5 flex min-h-12 w-full cursor-not-allowed items-center justify-center gap-2 border-2 border-cream/40 bg-cream/10 px-4 font-mono text-xs font-bold uppercase tracking-widest text-cream/50"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden />
                {isFa ? ui.checkout_fa : ui.checkout_en}
              </button>
              <p className="mt-2 text-center font-mono text-[9px] uppercase tracking-widest text-mustard">
                {isFa ? ui.checkout_note_fa : ui.checkout_note_en}
              </p>

              <Link
                href="/shop"
                className="mt-5 flex min-h-11 items-center justify-center gap-2 border-2 border-ink bg-cream px-4 font-mono text-[10px] font-bold uppercase tracking-widest text-ink hover:bg-surface-dim"
              >
                <Arrow className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
                {isFa ? ui.back_shop_fa : ui.back_shop_en}
              </Link>
            </div>
            <p className="mt-3 font-mono text-[9px] uppercase leading-relaxed tracking-widest text-ink-soft">
              {t(shopUi, "kicker")} · {isFa ? "حداکثر ۹۹ از هر قلم" : "MAX 99 PER ITEM"}
            </p>
          </aside>
        </div>
      </section>
    </div>
  );
}
