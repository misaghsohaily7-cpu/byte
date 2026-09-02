import { NextResponse } from "next/server";
import { getProvider } from "@/lib/payments";
import {
  getPaymentByOrderRef,
  settlePaymentFromPending,
} from "@/lib/repositories/payments";

/**
 * /api/payments/callback (R5b Phase 2) — MERCHANT BROWSER-RETURN.
 * Public by design: this is where every gateway sends the user back
 * (zarinpal tomorrow, the mock's 303 chain today). The `ref` query param
 * is the orderRef; providers may append their own params — pass-through
 * is allowed, but the browser return is NEVER trusted alone: a pending
 * row is settled ONLY after verifyPayment() confirms server-to-server.
 *
 * Flow for the mock: the settle endpoint already verified + settled the
 * row inside its own request (atomic — no restart window), so this
 * route is an idempotent pass-through redirect to the receipt page.
 * Flow for real gateways later: row arrives "pending" → verify now →
 * settle → same receipt redirect. One route, both worlds.
 *
 * Redirects (never JSON — the browser is in flight):
 *   /payments/result?ref=…           normal landing (receipt shows state)
 *   /payments/result?ref=…&missing=1 unknown orderRef
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const ref = url.searchParams.get("ref") ?? "";
  const resultUrl = (extra: string) =>
    NextResponse.redirect(new URL(`/payments/result?ref=${encodeURIComponent(ref)}${extra}`, url), 303);

  if (!ref) return resultUrl("&missing=1");
  const payment = await getPaymentByOrderRef(ref);
  if (!payment) return resultUrl("&missing=1");

  if (payment.status === "pending") {
    try {
      const provider = getProvider();
      const verified = await provider.verifyPayment(ref);
      await settlePaymentFromPending(ref, {
        paid: verified.paid,
        providerRef: verified.providerRef,
        rawOutcome:
          typeof verified.raw?.outcome === "string" ? verified.raw.outcome : undefined,
      });
    } catch (err) {
      console.error("[payments] callback verify failed:", err);
      // fall through — the receipt page shows the row's honest state
    }
  }

  return resultUrl("");
}
