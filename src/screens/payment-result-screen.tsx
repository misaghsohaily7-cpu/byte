"use client";

/**
 * RECEIPT.DAT (R5b Phase 2) — retro ledger card. Status-driven tone:
 * paid = leaf, cancelled = mustard, failed/pending = ink. Shows the
 * gateway receipt id for BOTH outcomes (audit-trail rule) + orderRef +
 * provider + fa-IR date. Honest on every path, including unknown ref.
 */
import { useEffect, useRef } from "react";
import Link from "next/link";
import { BadgeCheck, Ban, FileQuestion, Home, ReceiptText, RefreshCcw } from "lucide-react";
import { UI, type Bilingual } from "@/data/client";
import { useCart } from "@/context/cart-context";
import { useLanguage } from "@/context/language-context";
import type { PaymentView } from "@/lib/repositories/payments";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ui = UI.payments as Bilingual & Record<string, string>;

const STATUS_DESCRIPTION: Record<PaymentView["status"], string> = {
  paid: "result_paid_sub",
  pending: "result_pending_sub",
  failed: "result_failed_sub",
  cancelled: "result_cancelled_sub",
};

const STATUS_TONE: Record<string, string> = {
  paid: "bg-leaf-deep text-surface",
  cancelled: "bg-mustard text-ink-on-accent",
  failed: "bg-ink text-surface",
  pending: "bg-surface-dim text-ink",
};

function fmtAmount(amount: number, isFa: boolean): string {
  return new Intl.NumberFormat(isFa ? "fa-IR" : "en-US").format(amount);
}

export function PaymentResultScreen({ payment }: { payment: PaymentView | null }) {
  const { t, isFa } = useLanguage();
  const { clear } = useCart();
  const clearedOrderRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      payment &&
      payment.status === "paid" &&
      payment.shopOrderRef &&
      clearedOrderRef.current !== payment.orderRef
    ) {
      clearedOrderRef.current = payment.orderRef;
      clear();
    }
  }, [payment, clear]);

  const statusLabel = (status: string) =>
    t(ui, `status_${status}`) || status.toUpperCase();

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: isFa ? ui.result_title_fa : ui.result_title_en }]} />

      {/* ---------------- page header ---------------- */}
      <section className="border-b-2 border-border bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {t(ui, "result_kicker")}
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold sm:text-5xl">
            {t(ui, "result_title")}
          </h1>
          {payment && <p className="mt-4 max-w-[65ch] leading-7 text-ink-soft">{t(ui, STATUS_DESCRIPTION[payment.status])}</p>}
        </div>
      </section>

      {/* ---------------- receipt card ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto w-full max-w-md px-4 py-10 sm:px-6">
          {!payment ? (
            <div className="surface-raised p-8 text-center">
              <FileQuestion className="mx-auto h-10 w-10 text-ink-soft" aria-hidden />
              <p className="mt-5 font-display text-lg font-bold leading-relaxed">
                {t(ui, "missing")}
              </p>
              <p className="mt-3 text-sm leading-6 text-ink-soft">{t(ui, "missing_next")}</p>
              <Button asChild variant="outline" className="mt-6">
                <Link href="/me?tab=payments">{t(ui, "history")}</Link>
              </Button>
            </div>
          ) : (
            <div className="surface-raised overflow-hidden">
              {/* status strip */}
              <div
                className={cn(
                  "flex items-center justify-between border-b-2 border-border px-5 py-3",
                  STATUS_TONE[payment.status] ?? STATUS_TONE.failed,
                )}
              >
                <span className="flex items-center gap-2 font-display text-lg font-black">
                  {payment.status === "paid" ? (
                    <BadgeCheck className="h-5 w-5" aria-hidden />
                  ) : payment.status === "cancelled" ? (
                    <Ban className="h-5 w-5" aria-hidden />
                  ) : (
                    <RefreshCcw className="h-5 w-5" aria-hidden />
                  )}
                  {statusLabel(payment.status)}
                </span>
                <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] opacity-80">
                  {payment.status}
                </span>
              </div>

              <div className="p-5">
                <p className="text-center font-display text-4xl font-black tabular-nums">
                  {fmtAmount(payment.amount, isFa)}
                  <span className="ms-2 font-mono text-sm font-bold text-ink-soft">
                    {payment.currency}
                  </span>
                </p>

                {payment.membershipPeriod && (
                  <div className="mt-4 border-2 border-line bg-cream px-4 py-3 text-center">
                    <p className="font-display text-sm font-bold">
                      {isFa ? payment.planNameFa : payment.planNameEn}
                    </p>
                    <p className="mt-1 text-xs leading-5 text-ink-soft">
                      {isFa ? "دورهٔ عضویت" : "Membership term"}: {new Date(payment.membershipPeriod.startedAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")} – {new Date(payment.membershipPeriod.expiresAt).toLocaleDateString(isFa ? "fa-IR" : "en-US")}
                    </p>
                  </div>
                )}

                {payment.shopOrderRef && (
                  <div className="mt-4 border-2 border-line bg-cream px-4 py-3 text-center">
                    <p className="font-display text-sm font-bold">
                      {isFa ? "سفارش فروشگاه ثبت و تأیید شد" : "Shop order recorded"}
                    </p>
                    <p dir="ltr" className="mt-1 font-mono text-xs font-bold text-ink-soft">
                      {payment.shopOrderRef}
                    </p>
                  </div>
                )}

                <dl className="mt-5 divide-y divide-dashed divide-line border-t border-dashed border-line">
                  {(
                    [
                      ["order_ref", payment.orderRef, true],
                      ["provider_ref", payment.providerRef ?? "—", true],
                      ["provider", payment.provider, true],
                      [
                        "date",
                        new Intl.DateTimeFormat(isFa ? "fa-IR" : "en-US", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        }).format(new Date(payment.createdAt)),
                        false,
                      ],
                    ] as const
                  ).map(([key, value, ltr]) => (
                    <div key={key} className="flex items-center justify-between gap-3 py-2.5">
                      <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
                        {t(ui, key)}
                      </dt>
                      <dd dir={ltr ? "ltr" : undefined} className="font-mono text-xs font-bold">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-6 grid gap-3">
                  <Button asChild>
                    <Link href="/">
                      <Home className="me-2 h-4 w-4" aria-hidden />
                      {t(ui, "back_home")}
                    </Link>
                  </Button>
                  <Button asChild variant="outline">
                    <Link href="/me?tab=payments">
                      <ReceiptText className="me-2 h-4 w-4" aria-hidden />
                      {t(ui, "history")}
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
