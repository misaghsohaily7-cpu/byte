import { getProviderByName } from "@/lib/payments";
import {
  claimPaymentReconciliation,
  finishPaymentReconciliation,
  getPaymentByOrderRef,
  getPaymentForVerification,
  setPaymentReconciliationError,
  settlePaymentFromPending,
} from "@/lib/repositories/payments";

/** Verify using the authority and amount stored for this order, then settle once. */
export async function reconcilePayment(
  orderRef: string,
  callback?: { authority?: string | null; status?: string | null },
  options: { force?: boolean } = {},
) {
  const payment = await getPaymentForVerification(orderRef);
  if (!payment) return { payment: null, error: "not_found" as const };
  if (payment.status !== "pending") return { payment: await getPaymentByOrderRef(orderRef), error: null };
  if (!payment.gatewayRef) {
    await setPaymentReconciliationError(orderRef, "authority_missing");
    return { payment: await getPaymentByOrderRef(orderRef), error: "authority_missing" as const };
  }

  // Browser callbacks are untrusted. ZarinPal and Zibal return their gateway
  // token (Authority / trackId) on both successful and cancelled checkouts;
  // require it before acting on either status so a guessed order reference
  // cannot cancel a pending payment.
  const isRemoteIranianGateway = payment.provider === "zarinpal" || payment.provider === "zibal";
  if (isRemoteIranianGateway && callback && !callback.authority) {
    return { payment: await getPaymentByOrderRef(orderRef), error: "authority_missing" as const };
  }
  if (isRemoteIranianGateway && callback?.authority !== undefined && callback.authority !== payment.gatewayRef) {
    return { payment: await getPaymentByOrderRef(orderRef), error: "authority_mismatch" as const };
  }
  const status = callback?.status?.toUpperCase();
  if (payment.provider === "zarinpal" && callback?.status && status !== "OK" && status !== "NOK") {
    return { payment: await getPaymentByOrderRef(orderRef), error: null };
  }
  if (payment.provider === "zibal" && callback?.status && status !== "1" && status !== "0") {
    return { payment: await getPaymentByOrderRef(orderRef), error: null };
  }

  const claim = await claimPaymentReconciliation(orderRef, { force: options.force });
  if (!claim) {
    const current = await getPaymentForVerification(orderRef);
    return {
      payment: await getPaymentByOrderRef(orderRef),
      error: current && current.reconciliationAttempts >= 8
        ? "retry_limit_reached" as const
        : "reconciliation_busy_or_not_due" as const,
    };
  }

  const provider = getProviderByName(payment.provider);
  try {
    const result = await provider.verifyPayment(payment.gatewayRef, payment.amount, payment.currency);
    await settlePaymentFromPending(orderRef, {
      paid: result.paid,
      providerRef: result.providerRef,
      // Even a browser's NOK/cancelled callback must be confirmed server-to-server.
      // If verification says unpaid, preserve the useful cancelled state.
      rawOutcome:
        !result.paid &&
        ((payment.provider === "zarinpal" && status === "NOK") ||
          (payment.provider === "zibal" && status === "0"))
          ? "cancelled"
          : typeof result.raw?.outcome === "string"
            ? result.raw.outcome
            : undefined,
    });
    await finishPaymentReconciliation(orderRef, claim.token, { now: claim.now });
    return { payment: await getPaymentByOrderRef(orderRef), error: null };
  } catch (error) {
    await finishPaymentReconciliation(orderRef, claim.token, { error: "provider_or_settlement_unavailable", now: claim.now });
    throw error;
  }
}
