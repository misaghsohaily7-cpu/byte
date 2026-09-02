"use client";

/**
 * The fake gateway screen (R5b Phase 2) — a self-contained PSP look:
 * dashed "external zone" frame, mono amounts, the two actions of every
 * Iranian checkout («پرداخت موفق» / «لغو») as a NATIVE form POST (no
 * JS, no hydration dependence — the browser follows the 303 chain:
 * settle → callback → receipt).
 */
import Link from "next/link";
import { Banknote, ShieldAlert } from "lucide-react";
import { UI, type Bilingual } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import type { PaymentView } from "@/lib/repositories/payments";
import { RetroButton } from "@/components/retro/retro-button";

const ui = UI.payments as Bilingual & Record<string, string>;

/** IRR → fa-IR grouped digits (۱٬۹۰۰٬۰۰۰) — Persian-first display. */
function fmtAmount(amount: number, isFa: boolean): string {
  return new Intl.NumberFormat(isFa ? "fa-IR" : "en-US").format(amount);
}

export function MockCheckoutScreen({ payment }: { payment: PaymentView | null }) {
  const { t, isFa, dir } = useLanguage();

  if (!payment) {
    return (
      <div className="flex flex-1 flex-col bg-surface-dim">
        <div className="mx-auto flex w-full max-w-md flex-col items-center px-4 py-24 text-center">
          <ShieldAlert className="h-10 w-10 text-ink-soft" aria-hidden />
          <p className="mt-5 font-display text-lg font-bold leading-relaxed">
            {t(ui, "gateway_missing")}
          </p>
          <RetroButton asChild tone="secondary" className="mt-6">
            <Link href="/payments/mock/new">{t(ui, "back_console")}</Link>
          </RetroButton>
        </div>
      </div>
    );
  }

  const settled = payment.status !== "pending";
  const pendingRow = payment;

  return (
    <div className="flex flex-1 flex-col bg-surface-dim">
      <div className="mx-auto w-full max-w-md px-4 py-12 sm:px-6">
        {/* ============ "external zone" frame ============ */}
        <div className="border-2 border-dashed border-ink bg-cream p-2 shadow-hard">
          <div className="border-2 border-ink bg-surface">
            {/* gateway chrome strip */}
            <div className="flex items-center justify-between border-b-2 border-ink bg-ink px-4 py-2.5" dir="ltr">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-mustard">
                {t(ui, "gateway_kicker")}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-widest text-surface/70">
                {pendingRow.provider}
              </span>
            </div>

            <div className="p-6">
              <h1 className="font-display text-2xl font-bold">{t(ui, "gateway_title")}</h1>
              <p className="mt-2 text-sm leading-6 text-ink-soft">{t(ui, "gateway_sub")}</p>

              {/* amount panel */}
              <dl className="mt-6 border-2 border-ink bg-cream p-4 shadow-hard-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
                    {t(ui, "gateway_amount")}
                  </dt>
                  <dd className="font-display text-3xl font-black tabular-nums">
                    {fmtAmount(pendingRow.amount, isFa)}
                    <span className="ms-2 font-mono text-xs font-bold text-ink-soft">{pendingRow.currency}</span>
                  </dd>
                </div>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-dashed border-line pt-3">
                  <dt className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-ink-soft">
                    {t(ui, "gateway_order")}
                  </dt>
                  <dd dir="ltr" className="font-mono text-xs font-bold">
                    {pendingRow.orderRef}
                  </dd>
                </div>
              </dl>

              {settled ? (
                /* ============ already terminal ============ */
                <div className="mt-6 text-center">
                  <p className="font-display text-base font-bold leading-relaxed">
                    {t(ui, "gateway_settled")}
                  </p>
                  <RetroButton asChild tone="secondary" className="mt-5 w-full">
                    <Link href={`/payments/result?ref=${encodeURIComponent(pendingRow.orderRef)}`}>
                      {t(ui, "view_receipt")}
                    </Link>
                  </RetroButton>
                </div>
              ) : (
                /* ============ THE TWO ACTIONS — native form POST ============ */
                <form
                  action="/api/payments/mock/settle"
                  method="POST"
                  className="mt-6 grid grid-cols-2 gap-3"
                  aria-label={t(ui, "gateway_title")}
                >
                  <input type="hidden" name="ref" value={pendingRow.orderRef} />
                  <RetroButton type="submit" tone="success" name="outcome" value="paid" className="col-span-2 h-12 text-base">
                    <Banknote className="me-2 h-4 w-4" aria-hidden />
                    {t(ui, "pay_now")}
                  </RetroButton>
                  <RetroButton type="submit" tone="ghost" name="outcome" value="cancelled" className="col-span-2 border-2 border-ink">
                    {t(ui, "cancel")}
                  </RetroButton>
                </form>
              )}
            </div>

            <p dir={dir} className="border-t-2 border-dashed border-line bg-cream px-6 py-3 text-center font-mono text-[10px] uppercase tracking-[0.25em] text-ink-soft">
              NO REAL MONEY · DEV ONLY
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
