"use client";

/**
 * MOCK.SYS — dev console screen (R5b Phase 2).
 * Signed-out visitors see an honest login gate (no auto-bounce — this
 * is a console, not a protected file). Amount in IRR → POST
 * /api/payments → browser handed to the fake gateway checkout.
 */
import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, LogIn, TerminalSquare } from "lucide-react";
import { UI, type Bilingual } from "@/data/client";
import { useLanguage } from "@/context/language-context";
import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { RetroButton } from "@/components/retro/retro-button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const ui = UI.payments as Bilingual & Record<string, string>;

export function MockConsoleScreen() {
  const { t, isFa } = useLanguage();
  const { status } = useSession();
  const router = useRouter();
  const [amount, setAmount] = useState("290000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function createPayment(e: React.FormEvent) {
    e.preventDefault();
    setError(false);
    const n = Number(amount.replace(/[^\d]/g, ""));
    if (!Number.isFinite(n) || n < 1000) return;
    setBusy(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: n, currency: "IRR" }),
      });
      const data = (await res.json()) as { redirectUrl?: string };
      if (!res.ok || !data.redirectUrl) {
        setError(true);
        setBusy(false);
        return;
      }
      router.push(data.redirectUrl);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <Breadcrumbs items={[{ label: isFa ? ui.console_title_fa : ui.console_title_en }]} />

      {/* ---------------- page header ---------------- */}
      <section className="border-b-2 border-ink bg-cream">
        <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 md:py-12">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.3em] text-[var(--vertical-primary)]">
            {t(ui, "console_kicker")}
          </p>
          <h1 className="mt-1 font-display text-4xl font-bold sm:text-5xl">
            {t(ui, "console_title")}
          </h1>
          <p className="mt-4 max-w-[65ch] leading-7 text-ink-soft">{t(ui, "console_sub")}</p>
        </div>
      </section>

      {/* ---------------- body ---------------- */}
      <section className="bg-surface-dim">
        <div className="mx-auto w-full max-w-md px-4 py-10 sm:px-6">
          {status === "loading" ? (
            <p dir="ltr" className="animate-blink py-24 text-center font-mono text-xs font-bold uppercase tracking-[0.3em] text-ink-soft">
              LOADING…
            </p>
          ) : status !== "authenticated" ? (
            /* ============ login gate ============ */
            <div className="border-2 border-ink bg-surface p-6 shadow-hard text-center">
              <LogIn className="mx-auto h-8 w-8 text-ink-soft" aria-hidden />
              <p className="mt-4 font-display text-lg font-bold leading-relaxed">
                {t(ui, "need_login")}
              </p>
              <RetroButton asChild className="mt-5 w-full">
                <Link href="/login">{t(ui, "login_btn")}</Link>
              </RetroButton>
            </div>
          ) : (
            /* ============ amount form ============ */
            <form
              onSubmit={createPayment}
              className="border-2 border-ink bg-surface p-6 shadow-hard"
              aria-label={t(ui, "console_title")}
            >
              <div className="flex items-center gap-2 border-b border-dashed border-line pb-4">
                <TerminalSquare className="h-5 w-5 text-leaf-deep" aria-hidden />
                <span dir="ltr" className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-leaf-deep">
                  {t(ui, "console_kicker")}
                </span>
              </div>

              <label htmlFor="mock-amount" className="mt-5 block font-mono text-xs font-bold uppercase tracking-[0.2em] text-ink-soft">
                {t(ui, "amount_label")}
              </label>
              <div className="relative mt-2">
                <CreditCard className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft ltr:left-3 rtl:right-3" aria-hidden />
                <Input
                  id="mock-amount"
                  inputMode="numeric"
                  dir="ltr"
                  value={amount}
                  onChange={(ev) => setAmount(ev.target.value)}
                  className="h-11 border-2 border-ink bg-cream pl-9 pr-3 font-mono text-base font-bold"
                  placeholder="290000"
                  required
                  minLength={4}
                  maxLength={12}
                />
              </div>

              <RetroButton type="submit" tone="success" disabled={busy} className="mt-6 w-full">
                {busy ? t(ui, "creating") : t(ui, "create_btn")}
              </RetroButton>

              {error && (
                <p role="alert" className="mt-4 border-2 border-ink bg-cream p-3 text-sm font-bold leading-6 shadow-hard-sm">
                  {t(ui, "console_error")}
                </p>
              )}

              <p dir="ltr" className="mt-5 border-t border-dashed border-line pt-4 font-mono text-[10px] leading-5 tracking-wide text-ink-soft">
                PAYMENT_PROVIDER=mock · POST /api/payments → pending → mock
                checkout → settle → paid/cancelled
              </p>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
